# dazy installer for Windows -- https://github.com/rschleitzer/dazy
#
#   irm https://raw.githubusercontent.com/rschleitzer/dazy/main/install.ps1 | iex
#
# Installs the editor into %USERPROFILE%\.dazy with NO administrator rights
# and nothing built: the program that serves the editor's page to a browser
# of this machine, the page itself (the editor, the engine that sets the
# pages, the outfit for DocBook), and a command `dazy`. It takes the archive
# of the newest release for this machine -- Windows 10 and newer on x64
# (windows-x86_64), Windows 11 on arm64 (windows-arm64) --, holds it against
# the checksum published beside it, starts the program once to see that it
# runs here, and only then puts it in the place of an older one. Nothing is
# changed outside that directory: the line that puts `dazy` on the PATH is
# SAID, not run.
#
# Then:
#   & "$env:USERPROFILE\.dazy\bin\dazy.cmd" <directory>
#       the editor at a directory; it says an address of this machine to
#       open in a browser. In an empty directory the page offers "begin a
#       book here".
#
# Environment:
#   DAZY_PREFIX         where it is installed (default %USERPROFILE%\.dazy)
#   DAZY_VERSION        the release to take, by its name (2026-12-24-0123abc);
#                       default: the newest
#   DAZY_INSTALL_BASE   where the archive and its checksum lie, in place of
#                       the releases on GitHub: a directory of this machine,
#                       or an address under which they lie side by side
#                       (with a file `latest` that names the newest)
#   DAZY_UNINSTALL      1: remove what this script installed
#
# Uninstall:  $env:DAZY_UNINSTALL = '1'; irm https://raw.githubusercontent.com/rschleitzer/dazy/main/install.ps1 | iex
#   (or remove %USERPROFILE%\.dazy by hand; what the program keeps for you
#   -- the directories opened last -- lies in %APPDATA%\dazy and is said,
#   not removed)
#
# Layout:  <prefix>\app           the archive as it unpacks: dazy-serve.exe,
#                                 dazy.cmd, page\, the licences, VERSION
#          <prefix>\bin\dazy.cmd  the command
#
# The programs are not signed. Fetched by this script they start; an
# archive fetched with a browser carries the mark of the web, and Windows
# asks before it starts the program of one (the README says more).
# Written for Windows PowerShell 5.1, which every Windows 10 has.

function Install-Dazy {
    $ErrorActionPreference = 'Stop'
    $repository = 'rschleitzer/dazy'
    function Say([string]$m) { Write-Host "dazy-install: $m" }

    $prefix = if ($env:DAZY_PREFIX) { $env:DAZY_PREFIX } else { Join-Path $env:USERPROFILE '.dazy' }
    $app = Join-Path $prefix 'app'
    $bin = Join-Path $prefix 'bin'
    $kept = if ($env:XDG_CONFIG_HOME) { Join-Path $env:XDG_CONFIG_HOME 'dazy' } else { Join-Path $env:APPDATA 'dazy' }

    # ---- uninstall
    if ($env:DAZY_UNINSTALL -eq '1') {
        if (-not (Test-Path $app) -and -not (Test-Path (Join-Path $bin 'dazy.cmd'))) { Say "nothing is installed in $prefix"; $script:dazyDone = $true; return }
        foreach ($d in @($app, (Join-Path $prefix 'app.new'), (Join-Path $prefix 'app.old'))) { if (Test-Path $d) { Remove-Item -Recurse -Force $d } }
        $command = Join-Path $bin 'dazy.cmd'
        if (Test-Path $command) { Remove-Item -Force $command }
        foreach ($d in @($bin, $prefix)) { if ((Test-Path $d) -and -not (Get-ChildItem -Force $d)) { Remove-Item -Force $d } }
        Say "removed from $prefix"
        if (Test-Path $kept) { Say "what the program kept for you is still there: $kept  (Remove-Item -Recurse it, if you want it gone)" }
        Say "an entry that put $bin on your PATH is yours to take out"
        $script:dazyDone = $true
        return
    }

    # ---- the machine's architecture, not this PowerShell's: an x64
    # PowerShell on an arm64 Windows says AMD64 for itself, and so do both
    # variables in an emulated process -- the machine's own value is in the
    # registry
    $machine = $env:PROCESSOR_ARCHITECTURE
    if ($env:PROCESSOR_ARCHITEW6432) { $machine = $env:PROCESSOR_ARCHITEW6432 }
    try {
        $native = (Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager\Environment').PROCESSOR_ARCHITECTURE
        if ($native) { $machine = $native }
    } catch { }
    if ($machine -eq 'ARM64') { $arch = 'arm64' }
    elseif ($machine -eq 'AMD64') { $arch = 'x86_64' }
    else { Say "error: there is no archive for a $machine machine: dazy is built from its sources there (README)"; return }
    $system = "windows-$arch"

    $tar = Join-Path $env:SystemRoot 'System32\tar.exe'
    if (-not (Test-Path $tar)) { Say "error: no $tar -- Windows 10 1803 or newer is needed"; return }

    $base = $env:DAZY_INSTALL_BASE
    $local = $base -and (Test-Path $base -PathType Container)
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
    $ProgressPreference = 'SilentlyContinue'

    # ---- which release: the one named, else the newest
    $version = $env:DAZY_VERSION
    if (-not $version) {
        if ($local) {
            $latest = Join-Path $base 'latest'
            if (Test-Path $latest) { $version = (Get-Content $latest -Raw).Trim() }
            else {
                $found = Get-ChildItem $base -Filter "dazy-*-$system.zip" | Sort-Object Name | Select-Object -Last 1
                if ($found) { $version = $found.Name.Substring(5, $found.Name.Length - 5 - "-$system.zip".Length) }
            }
            if (-not $version) { Say "error: $base holds no archive for $system"; return }
        } elseif ($base) {
            try { $version = ((Invoke-WebRequest -UseBasicParsing "$base/latest").Content | Out-String).Trim() } catch { $version = $null }
            if (-not $version) { Say "error: cannot read which release is the newest ($base/latest) -- set DAZY_VERSION to its name"; return }
        } else {
            # (the release GitHub calls the latest, by the address it is shown at)
            try {
                $answer = Invoke-RestMethod -UseBasicParsing "https://api.github.com/repos/$repository/releases/latest"
                $version = $answer.tag_name
            } catch { $version = $null }
            if (-not $version) { Say "error: cannot read which release is the newest (https://github.com/$repository/releases) -- set DAZY_VERSION to its name"; return }
        }
    }
    $archive = "dazy-$version-$system.zip"

    $work = Join-Path ([System.IO.Path]::GetTempPath()) ("dazy-install-" + [System.Guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Force $work | Out-Null
    $new = Join-Path $prefix 'app.new'
    $ok = $false
    try {
        # ---- the archive and its checksum
        $dest = Join-Path $work $archive
        $sumFile = "$dest.sha256"
        if ($local) {
            $src = Join-Path $base $archive
            if (-not (Test-Path $src)) { Say "error: no $src"; return }
            if (-not (Test-Path "$src.sha256")) { Say "error: no $src.sha256: an archive is not installed unchecked"; return }
            Copy-Item $src $dest
            Copy-Item "$src.sha256" $sumFile
        } else {
            $from = if ($base) { $base } else { "https://github.com/$repository/releases/download/$version" }
            Say "fetching $from/$archive"
            try { Invoke-WebRequest -UseBasicParsing -Uri "$from/$archive" -OutFile $dest }
            catch { Say "error: the release $version has no archive for $system ($from/$archive): a release before the application was handed out, a name that is none, or a release this system's archive is still to be handed in to -- then run this again later, or take the release before it with DAZY_VERSION=<its name>; https://github.com/$repository/releases lists them"; return }
            try { Invoke-WebRequest -UseBasicParsing -Uri "$from/$archive.sha256" -OutFile $sumFile }
            catch { Say "error: no checksum beside the archive ($from/$archive.sha256): it is not installed unchecked"; return }
        }
        $want = ((Get-Content $sumFile -Raw).Trim() -split '\s+')[0].ToLower()
        $got = (Get-FileHash -Algorithm SHA256 $dest).Hash.ToLower()
        if (-not $want -or $got -ne $want) { Say "error: checksum mismatch for $archive -- the download is damaged, or not the one published (nothing was installed)"; return }

        # ---- unpacked beside the place it goes to, and started once
        New-Item -ItemType Directory -Force $prefix | Out-Null
        if (Test-Path $new) { Remove-Item -Recurse -Force $new }
        New-Item -ItemType Directory -Force $new | Out-Null
        & $tar -x -f $dest -C $new | Out-Host
        if ($LASTEXITCODE -ne 0) { Say "error: $archive did not unpack"; return }
        # (the archive holds one directory, named as it is)
        $inner = Join-Path $new "dazy-$version-$system"
        $program = Join-Path $inner 'dazy-serve.exe'
        if (-not (Test-Path $program) -or -not (Test-Path (Join-Path $inner 'page\index.html'))) { Say "error: the archive is not the application: no dazy-serve.exe with its page"; return }
        $ErrorActionPreference = 'Continue'
        $said = & $program --version 2>&1 | Out-String
        $rc = $LASTEXITCODE
        $ErrorActionPreference = 'Stop'
        if ($rc -ne 0) { Say "error: the program does not start on this machine (rc $rc): $said"; return }

        # ---- into place: only now is what was installed touched
        $old = Join-Path $prefix 'app.old'
        if (Test-Path $old) { Remove-Item -Recurse -Force $old }
        if (Test-Path $app) { Rename-Item $app 'app.old' }
        Move-Item $inner $app
        if (Test-Path $old) { Remove-Item -Recurse -Force $old }
        New-Item -ItemType Directory -Force $bin | Out-Null
        # the command: the program finds its page beside itself
        $lines = @('@echo off',
            'rem dazy [directory [document [stylesheet [declaration]]]] -- the editor at a',
            'rem directory of this machine; it says the address to open in a browser.',
            '"%~dp0..\app\dazy-serve.exe" %*')
        [System.IO.File]::WriteAllText((Join-Path $bin 'dazy.cmd'), (($lines -join "`r`n") + "`r`n"), (New-Object System.Text.ASCIIEncoding))

        Write-Host ""
        Say "done: $($said.Trim())"
        Write-Host "  installed in $prefix (the licences and VERSION lie in $app)"
        Write-Host ""
        Write-Host "  Begin:      mkdir mybook; & `"$bin\dazy.cmd`" mybook"
        Write-Host "              open the address it says in a browser, and there: `"begin a book here`""
        Write-Host "  On PATH:    [Environment]::SetEnvironmentVariable('Path', [Environment]::GetEnvironmentVariable('Path', 'User') + ';$bin', 'User')"
        Write-Host "              (for your user, seen by new terminals; then: dazy mybook)"
        Write-Host "  Again:      this script, to take a newer release"
        Write-Host "  Uninstall:  `$env:DAZY_UNINSTALL = '1'; irm https://raw.githubusercontent.com/$repository/main/install.ps1 | iex"
        $ok = $true
        $script:dazyDone = $true
    } finally {
        if (Test-Path $new) { Remove-Item -Recurse -Force $new -ErrorAction SilentlyContinue }
        Remove-Item -Recurse -Force $work -ErrorAction SilentlyContinue
    }
}

$script:dazyDone = $false
Install-Dazy
# As a file (powershell -File install.ps1) the exit code says how it went;
# piped into iex there is no file, and `exit` would close the user's terminal.
if ($MyInvocation.MyCommand.Path) {
    if ($script:dazyDone) { exit 0 } else { exit 1 }
}
