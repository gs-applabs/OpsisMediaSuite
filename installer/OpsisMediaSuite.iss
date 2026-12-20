; Opsis Media Suite (formerly Waveframe) - machine-wide Inno Setup installer. Legacy Waveframe migration requires explicit manual uninstall.
; Build:  npm run dist        (creates release\win-unpacked and the portable exe via electron-builder)
;         ISCC.exe /DMyAppVersion=1.7.0 installer\OpsisMediaSuite.iss      -> installer\output\OpsisMediaSuite-Setup-<version>.exe
; Greek.isl is the unofficial community translation from the Inno Setup repository (copied in Languages\ so the script compiles anywhere).

#if Ver < EncodeVer(7, 0, 0)
  #error This script needs Inno Setup 7 or newer.
#endif

#ifndef MyAppVersion
  #define MyAppVersion "3.1.1"
#endif
#ifndef MyBinaryVersion
  #define MyBinaryVersion "3.1.1.100"
#endif
#define MyAppName "Opsis Media Suite"
#define MyAppExeName "Opsis Media Suite.exe"
#define PreReleaseAppId "{B3E7A5D1-4C62-4F08-9A7E-2D51C8F06B94}"
#define OldAppId "{6F1D2C84-3B7A-4E59-A0C2-9D4E8B5A17F3}"   ; the AppId never changes: the product was renamed, not replaced
#define MySourceDir "..\release\win-unpacked"

[Setup]
AppId={{6F1D2C84-3B7A-4E59-A0C2-9D4E8B5A17F3}
UsePreviousAppDir=no
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppPublisher=gs-applabs
AppCopyright=Copyright (c) 2026 gs-applabs
VersionInfoCompany=gs-applabs
VersionInfoDescription={#MyAppName} Setup
VersionInfoVersion={#MyBinaryVersion}
VersionInfoCopyright=Copyright (c) 2026 gs-applabs
VersionInfoProductName={#MyAppName}
VersionInfoProductVersion={#MyBinaryVersion}
VersionInfoProductTextVersion={#MyAppVersion}
AppPublisherURL=https://github.com/gs-applabs/OpsisMediaSuite
AppSupportURL=https://github.com/gs-applabs/OpsisMediaSuite/issues
DefaultDirName={autopf}\{#MyAppName}
DefaultGroupName={#MyAppName}
DisableProgramGroupPage=yes
UninstallDisplayIcon={app}\{#MyAppExeName}
SetupIconFile=..\icon.ico
; Opsis Media Suite artwork instead of the default Inno disk-and-box (two sizes each for high-DPI)
WizardImageFile=wizard-product-light.png
WizardImageFileDynamicDark=wizard-product-dark.png
WizardImageBackColor=#3b2f9e
WizardImageBackColorDynamicDark=#15123a
WizardSmallImageFile=images\small-55x55.png,images\small-110x110.png
WizardSmallImageFileDynamicDark=images\small-55x55.png,images\small-110x110.png
OutputDir=output
OutputBaseFilename=OpsisMediaSuite-Setup-{#MyAppVersion}
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern dynamic
PrivilegesRequired=admin
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
ChangesAssociations=yes
CloseApplications=yes

[Languages]
Name: "greek"; MessagesFile: "Languages\Greek.isl"; LicenseFile: "..\build\license_el.txt"
Name: "english"; MessagesFile: "compiler:Default.isl"; LicenseFile: "..\build\license_en.txt"
Name: "french"; MessagesFile: "compiler:Languages\French.isl"; LicenseFile: "..\build\license_fr.txt"
Name: "german"; MessagesFile: "compiler:Languages\German.isl"; LicenseFile: "..\build\license_de.txt"

[CustomMessages]
greek.IntroTask=Αναπαραγωγή της εισαγωγής OPSIS (15 δευτερόλεπτα)
english.IntroTask=Play the OPSIS introduction (15 seconds)
french.IntroTask=Lire l'introduction OPSIS (15 secondes)
german.IntroTask=OPSIS-Einführung abspielen (15 Sekunden)
greek.AssocTask=Προσθήκη του Opsis Media Suite στο «Άνοιγμα με» για αρχεία ήχου
english.AssocTask=Add Opsis Media Suite to the "Open with" list for audio files
french.AssocTask=Ajouter Opsis Media Suite à la liste « Ouvrir avec » des fichiers audio
greek.AssocVideoTask=Προσθήκη του Opsis Media Suite στο «Άνοιγμα με» για αρχεία βίντεο
english.AssocVideoTask=Add Opsis Media Suite to the "Open with" list for video files
french.AssocVideoTask=Ajouter Opsis Media Suite à la liste « Ouvrir avec » des fichiers vidéo
german.AssocVideoTask=Opsis Media Suite zur Liste „Öffnen mit“ für Videodateien hinzufügen
german.AssocTask=Opsis Media Suite zur Liste „Öffnen mit“ für Audiodateien hinzufügen
greek.LegacyMigrationRequired=Εντοπίστηκε παλαιά εγκατάσταση Waveframe ή δοκιμαστική έκδοση. Δημιουργήστε αντίγραφο ασφαλείας των ρυθμίσεών σας και απεγκαταστήστε την παλαιά έκδοση από τις Ρυθμίσεις των Windows, χωρίς διαγραφή δεδομένων χρήστη. Εκκινήστε ξανά την εγκατάσταση.
english.LegacyMigrationRequired=An old Waveframe or preview installation was detected. Back up your settings and uninstall the old version from Windows Settings without removing user data. Then run setup again.
french.LegacyMigrationRequired=Une ancienne installation Waveframe ou une version de test a été détectée. Sauvegardez vos paramètres, désinstallez cette version depuis les paramètres Windows sans supprimer les données utilisateur, puis relancez le programme d'installation.
german.LegacyMigrationRequired=Eine alte Waveframe- oder Vorschauinstallation wurde erkannt. Sichern Sie Ihre Einstellungen, deinstallieren Sie die alte Version über die Windows-Einstellungen ohne Benutzerdaten zu löschen und starten Sie das Setup erneut.

greek.RepairMismatch=Η επιδιόρθωση απαιτεί την ίδια καταχωρισμένη έκδοση και τον ίδιο φάκελο εγκατάστασης.
greek.RepairReady=Επιδιόρθωση της ίδιας έκδοσης. Τα δεδομένα χρήστη διατηρούνται.
english.RepairMismatch=Repair requires the same registered version and installation directory.
english.RepairReady=Repair of the same version. User data is preserved.
french.RepairMismatch=La réparation exige la même version enregistrée et le même dossier d’installation.
french.RepairReady=Réparation de la même version. Les données utilisateur sont conservées.
german.RepairMismatch=Die Reparatur erfordert dieselbe registrierte Version und dasselbe Installationsverzeichnis.
german.RepairReady=Reparatur derselben Version. Benutzerdaten bleiben erhalten.

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"
Name: "assoc"; Description: "{cm:AssocTask}"; Flags: unchecked
Name: "assocvideo"; Description: "{cm:AssocVideoTask}"; Flags: unchecked

[Files]
Source: "{#MySourceDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

Source: "..\licenses\*"; DestDir: "{app}\licenses"; Flags: ignoreversion
Source: "..\LICENSE"; DestDir: "{app}"; DestName: "LICENSE.OpsisMediaSuite.txt"; Flags: ignoreversion
#ifdef OpsisCiRollbackFault
; Only a separately compiled, unpublished CI fixture. Fail after payload extraction and before uninstall-log finalization.
Source: "{tmp}\opsis-ci-intentional-missing-payload-7f6a0d.txt"; DestDir: "{app}"; Flags: external ignoreversion; ExternalSize: 1
#endif

[Icons]
Name: "{autoprograms}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; Tasks: desktopicon

[Registry]
; video "Open with" (2.3.0, taken over from Media Player Pro): same rule, never the default player
Root: HKA; Subkey: "Software\Classes\OpsisMediaSuite.Video"; ValueType: string; ValueData: "Opsis Media Suite video"; Flags: uninsdeletekey; Tasks: assocvideo
Root: HKA; Subkey: "Software\Classes\OpsisMediaSuite.Video\DefaultIcon"; ValueType: string; ValueData: "{app}\{#MyAppExeName},0"; Tasks: assocvideo
Root: HKA; Subkey: "Software\Classes\OpsisMediaSuite.Video\shell\open\command"; ValueType: string; ValueData: """{app}\{#MyAppExeName}"" ""%1"""; Tasks: assocvideo
Root: HKA; Subkey: "Software\Classes\.mp4\OpenWithProgids"; ValueType: string; ValueName: "OpsisMediaSuite.Video"; ValueData: ""; Flags: uninsdeletevalue; Tasks: assocvideo
Root: HKA; Subkey: "Software\Classes\.mkv\OpenWithProgids"; ValueType: string; ValueName: "OpsisMediaSuite.Video"; ValueData: ""; Flags: uninsdeletevalue; Tasks: assocvideo
Root: HKA; Subkey: "Software\Classes\.avi\OpenWithProgids"; ValueType: string; ValueName: "OpsisMediaSuite.Video"; ValueData: ""; Flags: uninsdeletevalue; Tasks: assocvideo
Root: HKA; Subkey: "Software\Classes\.mov\OpenWithProgids"; ValueType: string; ValueName: "OpsisMediaSuite.Video"; ValueData: ""; Flags: uninsdeletevalue; Tasks: assocvideo
Root: HKA; Subkey: "Software\Classes\.webm\OpenWithProgids"; ValueType: string; ValueName: "OpsisMediaSuite.Video"; ValueData: ""; Flags: uninsdeletevalue; Tasks: assocvideo
Root: HKA; Subkey: "Software\Classes\.m4v\OpenWithProgids"; ValueType: string; ValueName: "OpsisMediaSuite.Video"; ValueData: ""; Flags: uninsdeletevalue; Tasks: assocvideo
Root: HKA; Subkey: "Software\Classes\.wmv\OpenWithProgids"; ValueType: string; ValueName: "OpsisMediaSuite.Video"; ValueData: ""; Flags: uninsdeletevalue; Tasks: assocvideo
Root: HKA; Subkey: "Software\Classes\.mpg\OpenWithProgids"; ValueType: string; ValueName: "OpsisMediaSuite.Video"; ValueData: ""; Flags: uninsdeletevalue; Tasks: assocvideo
Root: HKA; Subkey: "Software\Classes\.mpeg\OpenWithProgids"; ValueType: string; ValueName: "OpsisMediaSuite.Video"; ValueData: ""; Flags: uninsdeletevalue; Tasks: assocvideo
Root: HKA; Subkey: "Software\Classes\.ogv\OpenWithProgids"; ValueType: string; ValueName: "OpsisMediaSuite.Video"; ValueData: ""; Flags: uninsdeletevalue; Tasks: assocvideo
; "Open with" entries only: they never take over the user's default player.
Root: HKA; Subkey: "Software\Classes\OpsisMediaSuite.Audio"; ValueType: string; ValueData: "Opsis Media Suite audio"; Flags: uninsdeletekey; Tasks: assoc
Root: HKA; Subkey: "Software\Classes\OpsisMediaSuite.Audio\DefaultIcon"; ValueType: string; ValueData: "{app}\{#MyAppExeName},0"; Tasks: assoc
Root: HKA; Subkey: "Software\Classes\OpsisMediaSuite.Audio\shell\open\command"; ValueType: string; ValueData: """{app}\{#MyAppExeName}"" ""%1"""; Tasks: assoc
Root: HKA; Subkey: "Software\Classes\.mp3\OpenWithProgids"; ValueType: string; ValueName: "OpsisMediaSuite.Audio"; ValueData: ""; Flags: uninsdeletevalue; Tasks: assoc
Root: HKA; Subkey: "Software\Classes\.wav\OpenWithProgids"; ValueType: string; ValueName: "OpsisMediaSuite.Audio"; ValueData: ""; Flags: uninsdeletevalue; Tasks: assoc
Root: HKA; Subkey: "Software\Classes\.flac\OpenWithProgids"; ValueType: string; ValueName: "OpsisMediaSuite.Audio"; ValueData: ""; Flags: uninsdeletevalue; Tasks: assoc
Root: HKA; Subkey: "Software\Classes\.ogg\OpenWithProgids"; ValueType: string; ValueName: "OpsisMediaSuite.Audio"; ValueData: ""; Flags: uninsdeletevalue; Tasks: assoc
Root: HKA; Subkey: "Software\Classes\.m4a\OpenWithProgids"; ValueType: string; ValueName: "OpsisMediaSuite.Audio"; ValueData: ""; Flags: uninsdeletevalue; Tasks: assoc
Root: HKA; Subkey: "Software\Classes\.opus\OpenWithProgids"; ValueType: string; ValueName: "OpsisMediaSuite.Audio"; ValueData: ""; Flags: uninsdeletevalue; Tasks: assoc
Root: HKA; Subkey: "Software\Classes\.wma\OpenWithProgids"; ValueType: string; ValueName: "OpsisMediaSuite.Audio"; ValueData: ""; Flags: uninsdeletevalue; Tasks: assoc

[Run]
; Optional, skippable introduction. Not waited for, never in silent installs.
Filename: "{app}\{#MyAppExeName}"; Parameters: "--installer-intro {language}"; Description: "{cm:IntroTask}"; Flags: nowait postinstall skipifsilent runasoriginaluser
Filename: "{app}\{#MyAppExeName}"; Description: "{cm:LaunchProgram,{#MyAppName}}"; Flags: nowait postinstall skipifsilent

[Code]
// Same AppId and normal Media Suite upgrades are retained. The older
// Waveframe/pre-release/NSIS installations are a separate trust boundary:
// never execute an UninstallString from registry in this elevated installer.
// Even HKLM records may point at a user-writable executable or reparse path.
function IsLegacyWaveframe(Root: Integer; Key: String): Boolean;
var
  Name: String;
begin
  Result := RegQueryStringValue(Root, Key, 'DisplayName', Name) and
    (Pos('waveframe', Lowercase(Trim(Name))) = 1);
end;

function LegacyInstallPresent: Boolean;
var
  Key: String;
begin
  Key := 'Software\Microsoft\Windows\CurrentVersion\Uninstall\{#PreReleaseAppId}_is1';
  Result := RegKeyExists(HKLM64, Key) or RegKeyExists(HKLM32, Key) or RegKeyExists(HKCU, Key);
  if Result then Exit;
  Key := 'Software\Microsoft\Windows\CurrentVersion\Uninstall\{#OldAppId}_is1';
  Result := IsLegacyWaveframe(HKLM64, Key) or IsLegacyWaveframe(HKLM32, Key) or IsLegacyWaveframe(HKCU, Key);
  if Result then Exit;
  Key := 'Software\Microsoft\Windows\CurrentVersion\Uninstall\com.example.waveframe';
  Result := RegKeyExists(HKLM64, Key) or RegKeyExists(HKLM32, Key) or RegKeyExists(HKCU, Key);
end;

procedure MigrateLegacyAutostart;
var
  Dummy: String;
begin
  // Only after legacy admission succeeds; preserve existing re-enable contract.
  if RegQueryStringValue(HKCU, 'Software\Microsoft\Windows\CurrentVersion\Run', 'Waveframe', Dummy) then
  begin
    if ForceDirectories(ExpandConstant('{userappdata}\waveframe')) and
      SaveStringToFile(ExpandConstant('{userappdata}\waveframe\reenable-autostart.flag'), '1', False) then
      RegDeleteValue(HKCU, 'Software\Microsoft\Windows\CurrentVersion\Run', 'Waveframe');
  end;
end;

function RepairRequested: Boolean;
begin
  Result := ExpandConstant('{param:REPAIR|0}') = '1';
end;

function MatchesRepairRegistration(const Dir: String): Boolean;
var
  Key, Version, Location: String;
begin
  Key := 'Software\Microsoft\Windows\CurrentVersion\Uninstall\{#OldAppId}_is1';
  Result := not RegKeyExists(HKCU, Key) and not RegKeyExists(HKLM32, Key) and
    RegQueryStringValue(HKLM64, Key, 'DisplayVersion', Version) and
    RegQueryStringValue(HKLM64, Key, 'InstallLocation', Location);
  if not Result then Exit;
  Result := (Version = '{#MyAppVersion}') and (Location <> '') and
    (CompareText(RemoveBackslashUnlessRoot(ExpandFileName(Location)),
      RemoveBackslashUnlessRoot(ExpandFileName(Dir))) = 0);
end;

function UpdateReadyMemo(Space, NewLine, MemoUserInfoInfo, MemoDirInfo, MemoTypeInfo, MemoComponentsInfo, MemoGroupInfo, MemoTasksInfo: String): String;
begin
  Result := MemoDirInfo + NewLine + NewLine + MemoGroupInfo + NewLine + MemoTasksInfo;
  if MatchesRepairRegistration(WizardDirValue) then
    Result := Result + NewLine + NewLine + CustomMessage('RepairReady');
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
begin
  if LegacyInstallPresent then
  begin
    Log('OPSIS_LEGACY_MANUAL_MIGRATION_REQUIRED');
    Result := CustomMessage('LegacyMigrationRequired');
    Exit;
  end;
  if RepairRequested and not MatchesRepairRegistration(WizardDirValue) then
  begin
    Log('OPSIS_REPAIR_REGISTRATION_MISMATCH');
    Result := CustomMessage('RepairMismatch');
    Exit;
  end;
  if RepairRequested then Log('OPSIS_REPAIR_MATCHED_REGISTRATION');
  MigrateLegacyAutostart;
  Result := '';
end;

// Inno does not restore overwritten payload bytes on every aborted upgrade.
// Keep the exact existing ASAR in the setup-owned temporary directory until commit.
// This is deliberately scoped to same-product ASAR recovery; legacy migration,
// other overwritten files, registry rollback and process termination are not certified.
var
  PreviousAsar, PreviousAsarHash: String;
  AsarRecoveryArmed, InstallCommitted: Boolean;

procedure CurStepChanged(CurStep: TSetupStep);
var
  InstalledAsar: String;
begin
  if CurStep = ssInstall then
  begin
    InstalledAsar := ExpandConstant('{app}\resources\app.asar');
    if FileExists(InstalledAsar) then
    begin
      PreviousAsar := ExpandConstant('{tmp}\opsis-previous-app.asar');
      PreviousAsarHash := GetSHA256OfFile(InstalledAsar);
      if not FileCopy(InstalledAsar, PreviousAsar, True) then
        RaiseException('Cannot preserve previous media payload; upgrade stopped.');
      if GetSHA256OfFile(PreviousAsar) <> PreviousAsarHash then
        RaiseException('Previous media payload backup verification failed.');
      AsarRecoveryArmed := True;
      Log('Verified previous media ASAR backup.');
    end;
  end;
  if CurStep = ssDone then
    InstallCommitted := True;
end;

procedure DeinitializeSetup;
var
  InstalledAsar: String;
begin
  if AsarRecoveryArmed and not InstallCommitted then
  begin
    InstalledAsar := ExpandConstant('{app}\resources\app.asar');
    try
      if not ForceDirectories(ExtractFileDir(InstalledAsar)) then
        RaiseException('Cannot recreate media resource directory.');
      if not FileCopy(PreviousAsar, InstalledAsar, False) then
        RaiseException('Cannot restore previous media ASAR.');
      if GetSHA256OfFile(InstalledAsar) <> PreviousAsarHash then
        RaiseException('Restored media ASAR hash mismatch.');
      Log('Verified restoration of previous media ASAR after aborted setup.');
    except
      Log('ERROR: Media ASAR recovery failed: ' + GetExceptionMessage);
      MsgBox('Media Suite upgrade recovery failed. Reinstall the previous version before launching.', mbError, MB_OK);
    end;
  end;
end;
