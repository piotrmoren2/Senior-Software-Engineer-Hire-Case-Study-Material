<#
.SYNOPSIS
Puts the current code on the demo server. Run after provision.ps1, and again for every release.

.DESCRIPTION
Builds the two images on this machine, copies them and docker-compose.yml to the server, and restarts
the stack there (remote-deploy.sh). The server runs the same compose file as a laptop does; only its
settings differ, and those are written on the server once and kept.

No registry is involved: the images travel as one file over SSH. That keeps the demo to one machine
and no extra accounts. A team would push to a registry from CI instead, and the server would pull.

The database's data is not touched by a release. Needs Docker and an SSH key the server accepts.

.EXAMPLE
./deploy.ps1 -HostName benchmarking-demo.polandcentral.cloudapp.azure.com
#>
param(
    [Parameter(Mandatory)][string]$HostName,
    [string]$User = "azureuser",
    [string]$SshKey = "$HOME/.ssh/id_ed25519"
)

$ErrorActionPreference = "Stop"
$PSNativeCommandUseErrorActionPreference = $true   # a failing docker, scp or ssh command stops the script

$repo = Resolve-Path "$PSScriptRoot/../.."
$server = "$User@$HostName"
# accept-new: trust the server's key the first time, and refuse to connect if it ever changes.
$ssh = @("-i", $SshKey, "-o", "StrictHostKeyChecking=accept-new")
$images = Join-Path ([System.IO.Path]::GetTempPath()) "benchmarking-images.tar"

Write-Host "Waiting for the server to finish its first boot"
ssh @ssh $server "cloud-init status --wait > /dev/null; docker --version"

Write-Host "Building the images"
docker compose --project-directory $repo build

Write-Host "Copying the images and the compose file to $HostName"
docker save --output $images benchmarking-api benchmarking-web
try {
    scp @ssh -C $images "$repo/docker-compose.yml" "$PSScriptRoot/remote-deploy.sh" "${server}:/opt/benchmarking/"
} finally {
    Remove-Item $images
}

Write-Host "Starting the stack on the server"
ssh @ssh $server "sh /opt/benchmarking/remote-deploy.sh $HostName"

Write-Host ""
Write-Host "Deployed: https://$HostName"
