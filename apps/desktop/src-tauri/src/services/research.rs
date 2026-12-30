use crate::windows::hidden_command;

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResearchSource {
    pub title: String,
    pub url: String,
}

#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WebResearchResult {
    pub success: bool,
    pub offline: bool,
    pub uncertain: bool,
    pub summary: String,
    pub sources: Vec<ResearchSource>,
    pub error: Option<String>,
}

#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WeatherResult {
    pub success: bool,
    pub offline: bool,
    pub city: Option<String>,
    pub temperature_c: Option<f64>,
    pub condition: Option<String>,
    pub wind_kmh: Option<f64>,
    pub observed_at: Option<String>,
    pub summary: String,
    pub sources: Vec<ResearchSource>,
    pub error: Option<String>,
}

fn sanitize_query_arg(raw: &str) -> String {
    raw.chars()
        .filter(|c| c.is_alphanumeric() || " .,?!-:()".contains(*c))
        .take(200)
        .collect()
}

pub fn research_web(query: &str) -> WebResearchResult {
    let clean = sanitize_query_arg(query);
    if clean.is_empty() {
        return WebResearchResult {
            success: false,
            offline: false,
            uncertain: true,
            summary: "Query cannot be empty.".into(),
            sources: vec![],
            error: Some("Empty query".into()),
        };
    }

    let ps = format!(
        r#"
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$headers = @{{ 'User-Agent' = 'LUNIP/0.2.1 (Windows Desktop Agent)' }}
$q = '{}'
$enc = [System.Uri]::EscapeDataString($q)
$sources = @()
$snippets = @()
$summary = $null

function Add-Source($title, $url, $snip) {{
  if (-not $url -or ($url -notmatch '^https?://')) {{ return }}
  if (($script:sources | Where-Object {{ $_.url -eq $url }}).Count -gt 0) {{ return }}
  $t = if ($title) {{ ([System.Net.WebUtility]::HtmlDecode(($title -replace '<[^>]+>', ' ')) -replace '\s+', ' ').Trim() }} else {{ $url }}
  $script:sources += [pscustomobject]@{{ title = $t; url = $url }}
  if ($snip) {{
    $s = ([System.Net.WebUtility]::HtmlDecode(($snip -replace '<[^>]+>', ' ')) -replace '\s+', ' ').Trim()
    if ($s.Length -gt 20) {{ $script:snippets += $s }}
  }}
}}

# 1. Optional Google Custom Search API (only if user configured env vars)
$gKey = $env:LUNIP_GOOGLE_CSE_KEY
$gCx = $env:LUNIP_GOOGLE_CSE_CX
if ($gKey -and $gCx) {{
  try {{
    $gUri = "https://www.googleapis.com/customsearch/v1?key=$gKey&cx=$gCx&q=$enc&num=3"
    $gRes = Invoke-RestMethod -Uri $gUri -Headers $headers -TimeoutSec 7
    if ($gRes.items) {{
      foreach ($it in $gRes.items) {{
        Add-Source ([string]$it.title) ([string]$it.link) ([string]$it.snippet)
      }}
    }}
  }} catch {{}}
}}

# 2. DuckDuckGo HTML Search (permitted public HTML endpoint, no API key)
if ($sources.Count -lt 2) {{
  try {{
    $ddgHtml = (Invoke-WebRequest -Uri "https://html.duckduckgo.com/html/?q=$enc" -Headers $headers -TimeoutSec 8).Content
    $linkMatches = [regex]::Matches($ddgHtml, '<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)</a>')
    $snipMatches = [regex]::Matches($ddgHtml, '<a[^>]*class="result__snippet"[^>]*>([\s\S]*?)</a>|<div[^>]*class="result__snippet"[^>]*>([\s\S]*?)</div>')
    $count = [Math]::Min(3, $linkMatches.Count)
    for ($i = 0; $i -lt $count; $i++) {{
      $rawHref = [System.Net.WebUtility]::HtmlDecode($linkMatches[$i].Groups[1].Value)
      if ($rawHref -match 'uddg=([^&]+)') {{
        $rawHref = [System.Uri]::UnescapeDataString($Matches[1])
      }} elseif ($rawHref.StartsWith('//')) {{
        $rawHref = 'https:' + $rawHref
      }}
      $titleHtml = $linkMatches[$i].Groups[2].Value
      $snipHtml = if ($i -lt $snipMatches.Count) {{
        if ($snipMatches[$i].Groups[1].Success) {{ $snipMatches[$i].Groups[1].Value }} else {{ $snipMatches[$i].Groups[2].Value }}
      }} else {{ "" }}
      Add-Source $titleHtml $rawHref $snipHtml
    }}
  }} catch {{}}
}}

# 3. DuckDuckGo Instant Answer JSON
if ($sources.Count -eq 0) {{
  try {{
    $ddg = Invoke-RestMethod -Uri "https://api.duckduckgo.com/?q=$enc&format=json&no_html=1&skip_disambig=1" -Headers $headers -TimeoutSec 7
    if ($ddg.AbstractText -and $ddg.AbstractURL) {{
      Add-Source ([string]$ddg.Heading) ([string]$ddg.AbstractURL) ([string]$ddg.AbstractText)
    }}
  }} catch {{}}
}}

# 4. Wikipedia Full-Text Search API (handles natural-language multi-word questions)
$isLiveNews = ($q -match '(?i)\b(latest|news|today|happening|trending|price|score)\b')
if ((-not $isLiveNews -and $snippets.Count -lt 2) -or $sources.Count -eq 0) {{
  try {{
    $topicQ = ($q -replace '(?i)^(what\s+is|what\s+are|who\s+is|who\s+was|who\s+won|explain|define|describe|tell\s+me\s+about|difference\s+between|compare|current)\s+', '').Trim()
    if (-not $topicQ) {{ $topicQ = $q }}
    $topicEnc = [System.Uri]::EscapeDataString($topicQ)
    $wikiQuery = Invoke-RestMethod -Uri "https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=$topicEnc&srlimit=2&format=json" -Headers $headers -TimeoutSec 8
    $hits = $wikiQuery.query.search
    if ($hits -and $hits.Count -gt 0) {{
      $bestTitle = [string]$hits[0].title
      $tEnc = [System.Uri]::EscapeDataString($bestTitle.Replace(' ', '_'))
      $wikiSum = Invoke-RestMethod -Uri "https://en.wikipedia.org/api/rest_v1/page/summary/$tEnc" -Headers $headers -TimeoutSec 8
      if ($wikiSum.extract) {{
        $wikiUrl = if ($wikiSum.content_urls.desktop.page) {{ [string]$wikiSum.content_urls.desktop.page }} else {{ "https://en.wikipedia.org/wiki/$tEnc" }}
        if (-not $isLiveNews) {{
          $summary = [string]$wikiSum.extract
        }}
        Add-Source $bestTitle $wikiUrl ([string]$wikiSum.extract)
      }}
    }}
  }} catch {{}}
}}

if (-not $summary -and $snippets.Count -gt 0) {{
  $summary = ($snippets | Select-Object -First 3) -join ' '
}}

if (-not $summary) {{
  # Reliable connectivity check (GET connecttest.txt or Wikipedia API with User-Agent)
  $online = $false
  try {{
    $r = Invoke-WebRequest -Uri "https://www.msftconnecttest.com/connecttest.txt" -Headers $headers -TimeoutSec 5
    if ($r.StatusCode -eq 200) {{ $online = $true }}
  }} catch {{
    try {{
      $r2 = Invoke-RestMethod -Uri "https://en.wikipedia.org/w/api.php?action=query&meta=siteinfo&format=json" -Headers $headers -TimeoutSec 5
      if ($r2) {{ $online = $true }}
    }} catch {{ $online = $false }}
  }}
  [pscustomobject]@{{ online = $online; summary = ""; sources = @() }} | ConvertTo-Json -Compress
}} else {{
  [pscustomobject]@{{ online = $true; summary = $summary; sources = ($sources | Select-Object -First 4) }} | ConvertTo-Json -Depth 4 -Compress
}}
"#,
        clean.replace('\'', "''")
    );

    let out = match hidden_command("powershell")
        .args(["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", &ps])
        .output()
    {
        Ok(o) => o,
        Err(e) => {
            return WebResearchResult {
                success: false,
                offline: true,
                uncertain: true,
                summary: "Unable to run web research locally.".into(),
                sources: vec![],
                error: Some(e.to_string()),
            }
        }
    };

    let stdout = String::from_utf8_lossy(&out.stdout).trim().to_string();
    let val: serde_json::Value = serde_json::from_str(&stdout).unwrap_or_default();
    let online = val.get("online").and_then(|v| v.as_bool()).unwrap_or(false);
    let summary = val
        .get("summary")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim()
        .to_string();

    if !online {
        return WebResearchResult {
            success: false,
            offline: true,
            uncertain: true,
            summary: "Internet access is unavailable. Live information cannot be retrieved right now.".into(),
            sources: vec![],
            error: Some("OFFLINE".into()),
        };
    }

    if summary.is_empty() {
        return WebResearchResult {
            success: false,
            offline: false,
            uncertain: true,
            summary: format!("I could not find a verified summary for \"{}\". You can try searching the web in your browser.", clean),
            sources: vec![],
            error: None,
        };
    }

    let sources: Vec<ResearchSource> = val
        .get("sources")
        .and_then(|v| serde_json::from_value(v.clone()).ok())
        .unwrap_or_default();

    WebResearchResult {
        success: true,
        offline: false,
        uncertain: false,
        summary,
        sources,
        error: None,
    }
}

fn wmo_weather_description(code: i64) -> &'static str {
    match code {
        0 => "Clear sky",
        1..=3 => "Partly cloudy",
        45 | 48 => "Foggy",
        51..=57 => "Drizzle",
        61..=67 => "Rain",
        71..=77 => "Snow",
        80..=82 => "Rain showers",
        95..=99 => "Thunderstorm",
        _ => "Variable conditions",
    }
}

pub fn get_weather_for_city(city: &str) -> WeatherResult {
    let clean = sanitize_query_arg(city);
    if clean.is_empty() {
        return WeatherResult {
            success: false,
            offline: false,
            city: None,
            temperature_c: None,
            condition: None,
            wind_kmh: None,
            observed_at: None,
            summary: "Please specify a city name.".into(),
            sources: vec![],
            error: Some("MISSING_CITY".into()),
        };
    }

    let ps = format!(
        r#"
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$enc = [System.Uri]::EscapeDataString('{}')
try {{
  $geo = Invoke-RestMethod -Uri "https://geocoding-api.open-meteo.com/v1/search?name=$enc&count=1&language=en&format=json" -TimeoutSec 8
  if (-not $geo.results -or $geo.results.Count -eq 0) {{
    [pscustomobject]@{{ online = $true; found = $false }} | ConvertTo-Json -Compress
    exit 0
  }}
  $loc = $geo.results[0]
  $lat = $loc.latitude
  $lon = $loc.longitude
  $wx = Invoke-RestMethod -Uri "https://api.open-meteo.com/v1/forecast?latitude=$lat&longitude=$lon&current=temperature_2m,weather_code,wind_speed_10m&timezone=auto" -TimeoutSec 8
  [pscustomobject]@{{
    online = $true
    found = $true
    city = "$($loc.name), $($loc.country)"
    temp = $wx.current.temperature_2m
    code = $wx.current.weather_code
    wind = $wx.current.wind_speed_10m
    time = $wx.current.time
  }} | ConvertTo-Json -Compress
}} catch {{
  [pscustomobject]@{{ online = $false }} | ConvertTo-Json -Compress
}}
"#,
        clean.replace('\'', "''")
    );

    let out = match hidden_command("powershell")
        .args(["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", &ps])
        .output()
    {
        Ok(o) => o,
        Err(e) => {
            return WeatherResult {
                success: false,
                offline: true,
                city: Some(clean),
                temperature_c: None,
                condition: None,
                wind_kmh: None,
                observed_at: None,
                summary: "Internet access is unavailable. Weather cannot be retrieved.".into(),
                sources: vec![],
                error: Some(e.to_string()),
            }
        }
    };

    let stdout = String::from_utf8_lossy(&out.stdout).trim().to_string();
    let val: serde_json::Value = serde_json::from_str(&stdout).unwrap_or_default();
    let online = val.get("online").and_then(|v| v.as_bool()).unwrap_or(false);
    if !online {
        return WeatherResult {
            success: false,
            offline: true,
            city: Some(clean),
            temperature_c: None,
            condition: None,
            wind_kmh: None,
            observed_at: None,
            summary: "Internet access is unavailable. Current weather cannot be retrieved offline.".into(),
            sources: vec![],
            error: Some("OFFLINE".into()),
        };
    }

    if val.get("found").and_then(|v| v.as_bool()) != Some(true) {
        return WeatherResult {
            success: false,
            offline: false,
            city: Some(clean.clone()),
            temperature_c: None,
            condition: None,
            wind_kmh: None,
            observed_at: None,
            summary: format!("Could not find weather location '{}'.", clean),
            sources: vec![],
            error: Some("CITY_NOT_FOUND".into()),
        };
    }

    let resolved_city = val.get("city").and_then(|v| v.as_str()).unwrap_or(&clean).to_string();
    let temp = val.get("temp").and_then(|v| v.as_f64());
    let code = val.get("code").and_then(|v| v.as_i64()).unwrap_or(0);
    let wind = val.get("wind").and_then(|v| v.as_f64());
    let time = val.get("time").and_then(|v| v.as_str()).map(String::from);
    let cond = wmo_weather_description(code).to_string();

    let summary = format!(
        "Weather in {}: {}°C, {}, wind {} km/h (updated {}).",
        resolved_city,
        temp.map(|t| format!("{:.1}", t)).unwrap_or_else(|| "?".into()),
        cond,
        wind.map(|w| format!("{:.1}", w)).unwrap_or_else(|| "?".into()),
        time.as_deref().unwrap_or("now")
    );

    WeatherResult {
        success: true,
        offline: false,
        city: Some(resolved_city),
        temperature_c: temp,
        condition: Some(cond),
        wind_kmh: wind,
        observed_at: time,
        summary,
        sources: vec![ResearchSource {
            title: "Open-Meteo Live Weather".into(),
            url: "https://open-meteo.com/".into(),
        }],
        error: None,
    }
}
