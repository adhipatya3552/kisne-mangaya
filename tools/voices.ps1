param([switch]$Narration)
# Generate offline fallback speech for devices without local Hindi or English voices.
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$synthType=[Windows.Media.SpeechSynthesis.SpeechSynthesizer,Windows.Media.SpeechSynthesis,ContentType=WindowsRuntime]
$streamType=[Windows.Media.SpeechSynthesis.SpeechSynthesisStream,Windows.Media.SpeechSynthesis,ContentType=WindowsRuntime]
$asTask=([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 -and $_.GetGenericArguments().Count -eq 1 } | Select-Object -First 1).MakeGenericMethod($streamType)
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
$outDir=if($Narration){'tmp'}else{'public/voices'}
$source=if($Narration){'tools/script.json'}else{'tools/voices.json'}
$null=New-Item -ItemType Directory -Force -Path $outDir
$data=Get-Content -Raw -Encoding UTF8 $source | ConvertFrom-Json
foreach($entry in $data.PSObject.Properties){
 $speaker=New-Object $synthType.FullName
 $target=if($entry.Name.StartsWith('hi')){'Microsoft Kalpana'}else{'Microsoft Heera'}
 $speaker.Voice=($synthType::AllVoices | Where-Object DisplayName -eq $target | Select-Object -First 1)
 $operation=$speaker.SynthesizeTextToStreamAsync([string]$entry.Value)
 $task=$asTask.Invoke($null,@($operation))
 $task.Wait()
 $stream=[System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($task.Result)
 $file=[IO.File]::Create((Join-Path (Get-Location) ($outDir+'/'+$entry.Name+'.wav')))
 try{$stream.CopyTo($file)}finally{$file.Dispose();$stream.Dispose();$speaker.Dispose()}
}
