<#
.SYNOPSIS
Puts a release on the demo server. Run after provision.ps1, and again for every release.

.DESCRIPTION
Copies the two images and docker-compose.yml to the server and restarts the stack there
(remote-deploy.sh). The server runs the same compose file as a laptop does; only its settings differ,
and those are written on the server once and kept.

A person runs it with no -Images, and it builds the images first. CI runs the same script with the
images it has just smoke-tested (-Images) and with the server's identity pinned (-KnownHosts).

No registry is involved: the images travel as one file over SSH. That keeps the demo to one machine
and no extra accounts. A team would push to a registry from CI instead, and the server would pull.

The database's data is not touched by a release. Needs Docker (unless -Images is given) and an SSH
key the server accepts.

.EXAMPLE
./deploy.ps1 -HostName hf-deal-benchmarking.polandcentral.cloudapp.azure.com -SshKey ~/.ssh/benchmarking-demo_ed25519
#>
param(
    [Parameter(Mandatory)][string]$HostName,
    [string]$User = "azureuser",
    [string]$SshKey = "$HOME/.ssh/id_ed25519",
    # Images already built and saved with "docker save". Without it they are built on this machine first.
    [string]$Images,
    # A known_hosts file holding the server's public key. With it, the script refuses to talk to any
    # other machine answering at that address. Without it, the key is trusted on first contact.
    [string]$KnownHosts
)

$ErrorActionPreference = "Stop"
$PSNativeCommandUseErrorActionPreference = $true   # a failing docker, scp or ssh command stops the script

$repo = Resolve-Path "$PSScriptRoot/../.."
$server = "$User@$HostName"
$home_on_server = "/opt/benchmarking"

$ssh = @("-i", $SshKey)
if ($KnownHosts) {
    # The path is quoted because SSH reads this option as a list of files separated by spaces.
    $ssh += "-o", "UserKnownHostsFile=`"$(Resolve-Path $KnownHosts)`"", "-o", "StrictHostKeyChecking=yes"
} else {
    $ssh += "-o", "StrictHostKeyChecking=accept-new"
}
if ($env:CI) {
    # In a pipeline nobody can answer a prompt. Fail at once instead of waiting for a passphrase.
    $ssh += "-o", "BatchMode=yes"
}

Write-Host "Waiting for the server to finish its first boot"
ssh @ssh $server "cloud-init status --wait > /dev/null; docker --version"

$built_here = -not $Images
if ($built_here) {
    Write-Host "Building the images"
    docker compose --project-directory $repo build
    $Images = Join-Path ([System.IO.Path]::GetTempPath()) "benchmarking-images.tar"
    docker save --output $Images benchmarking-api benchmarking-web
}

Write-Host "Copying the images and the compose file to $HostName"
try {
    scp @ssh -C $Images "${server}:$home_on_server/benchmarking-images.tar"
    scp @ssh "$repo/docker-compose.yml" "$PSScriptRoot/remote-deploy.sh" "${server}:$home_on_server/"
} finally {
    if ($built_here) { Remove-Item $Images }
}

Write-Host "Starting the stack on the server"
ssh @ssh $server "sh $home_on_server/remote-deploy.sh $HostName"

Write-Host ""
Write-Host "Deployed: https://$HostName"
