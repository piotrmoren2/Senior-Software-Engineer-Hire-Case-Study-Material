<#
.SYNOPSIS
Creates the demo server on Azure. Run once.

.DESCRIPTION
One small Linux machine in a resource group of its own, with Docker installed on first boot
(cloud-init.yml). The site's ports (80 and 443) are open to everyone; SSH is open only to -SshSource.

Everything this creates is in one resource group, so one command removes it all and stops the cost:

    az group delete --name rg-benchmarking-demo

Needs the Azure CLI, signed in (az login) to the subscription that pays for it.
After this, run deploy.ps1 to put the app on the server.

.EXAMPLE
./provision.ps1 -DnsLabel benchmarking-demo -SshSource 203.0.113.7
#>
param(
    # The first part of the site's address: <DnsLabel>.<Location>.cloudapp.azure.com. It must be free in the region.
    [Parameter(Mandatory)][string]$DnsLabel,
    # Who may reach the server over SSH: one address, or a range such as 203.0.113.0/24.
    [Parameter(Mandatory)][string]$SshSource,
    [string]$ResourceGroup = "rg-benchmarking-demo",
    [string]$Location = "polandcentral",
    [string]$VmName = "vm-benchmarking-demo",
    [string]$Size = "Standard_B1s",
    # The public half of the key that will be allowed to sign in. Passwords are off.
    [string]$SshPublicKey = "$HOME/.ssh/id_ed25519.pub"
)

$ErrorActionPreference = "Stop"
$PSNativeCommandUseErrorActionPreference = $true   # a failing az command stops the script

Write-Host "Creating resource group $ResourceGroup in $Location"
az group create --name $ResourceGroup --location $Location --tags purpose=take-home-demo --output none

Write-Host "Creating $VmName ($Size). This takes a minute or two"
az vm create `
    --resource-group $ResourceGroup `
    --name $VmName `
    --image Ubuntu2404 `
    --size $Size `
    --admin-username azureuser `
    --ssh-key-values $SshPublicKey `
    --authentication-type ssh `
    --public-ip-sku Standard `
    --public-ip-address-dns-name $DnsLabel `
    --os-disk-size-gb 30 `
    --storage-sku StandardSSD_LRS `
    --custom-data "$PSScriptRoot/cloud-init.yml" `
    --nsg-rule NONE `
    --output none

# The machine starts with every inbound port closed (--nsg-rule NONE). Open only what is needed.
$nsg = "${VmName}NSG"
Write-Host "Opening the site to everyone, and SSH to $SshSource only"
az network nsg rule create --resource-group $ResourceGroup --nsg-name $nsg --name allow-web --priority 100 `
    --access Allow --direction Inbound --protocol Tcp --destination-port-ranges 80 443 --source-address-prefixes Internet --output none
az network nsg rule create --resource-group $ResourceGroup --nsg-name $nsg --name allow-ssh --priority 110 `
    --access Allow --direction Inbound --protocol Tcp --destination-port-ranges 22 --source-address-prefixes $SshSource --output none

$hostName = az vm show --resource-group $ResourceGroup --name $VmName --show-details --query fqdns --output tsv
Write-Host ""
Write-Host "The server is $hostName"
Write-Host "Next: ./deploy.ps1 -HostName $hostName"
