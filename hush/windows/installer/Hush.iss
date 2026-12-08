; Hush — per-user installer (no admin prompt). Registers Hush as a browser so Windows offers it in Default apps.
#define AppVersion GetEnv("HUSH_VERSION")
#if AppVersion == ""
  #define AppVersion "1.0.0"
#endif

[Setup]
AppId={{6F1E9D2A-5B7C-4C3E-9A1D-2E8F4B6C7D10}
AppName=Hush
AppVersion={#AppVersion}
AppVerName=Hush {#AppVersion}
AppPublisher=Bruno
VersionInfoVersion={#AppVersion}
DefaultDirName={localappdata}\Programs\Hush
DisableDirPage=yes
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64
ArchitecturesInstallIn64BitMode=x64
OutputDir=..\..\dist
OutputBaseFilename=Hush-Setup
SetupIconFile=..\Assets\hush.ico
UninstallDisplayIcon={app}\Hush.exe
UninstallDisplayName=Hush
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
CloseApplications=yes
RestartApplications=no

[Tasks]
Name: "desktopicon"; Description: "Create a desktop shortcut"; Flags: unchecked

[Files]
Source: "..\..\out\*"; DestDir: "{app}"; Flags: recursesubdirs ignoreversion createallsubdirs

[Icons]
Name: "{userprograms}\Hush"; Filename: "{app}\Hush.exe"
Name: "{userdesktop}\Hush"; Filename: "{app}\Hush.exe"; Tasks: desktopicon

[Registry]
Root: HKCU; Subkey: "Software\Classes\HushURL"; ValueType: string; ValueName: ""; ValueData: "Hush web page"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Classes\HushURL\DefaultIcon"; ValueType: string; ValueName: ""; ValueData: "{app}\Hush.exe,0"
Root: HKCU; Subkey: "Software\Classes\HushURL\shell\open\command"; ValueType: string; ValueName: ""; ValueData: """{app}\Hush.exe"" ""%1"""
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Hush"; ValueType: string; ValueName: ""; ValueData: "Hush"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Hush\DefaultIcon"; ValueType: string; ValueName: ""; ValueData: "{app}\Hush.exe,0"
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Hush\shell\open\command"; ValueType: string; ValueName: ""; ValueData: """{app}\Hush.exe"""
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Hush\Capabilities"; ValueType: string; ValueName: "ApplicationName"; ValueData: "Hush"
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Hush\Capabilities"; ValueType: string; ValueName: "ApplicationDescription"; ValueData: "A quiet browser without ads or trackers"
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Hush\Capabilities"; ValueType: string; ValueName: "ApplicationIcon"; ValueData: "{app}\Hush.exe,0"
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Hush\Capabilities\StartMenu"; ValueType: string; ValueName: "StartMenuInternet"; ValueData: "Hush"
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Hush\Capabilities\URLAssociations"; ValueType: string; ValueName: "http"; ValueData: "HushURL"
Root: HKCU; Subkey: "Software\Clients\StartMenuInternet\Hush\Capabilities\URLAssociations"; ValueType: string; ValueName: "https"; ValueData: "HushURL"
Root: HKCU; Subkey: "Software\RegisteredApplications"; ValueType: string; ValueName: "Hush"; ValueData: "Software\Clients\StartMenuInternet\Hush\Capabilities"; Flags: uninsdeletevalue

[Run]
Filename: "{app}\Hush.exe"; Description: "Open Hush"; Flags: nowait postinstall skipifsilent
