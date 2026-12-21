#define InstallerVersion "0.0.1"

[Setup]
AppId={{E0A9A4ED-6CF8-4B4A-9C7A-0E1A6A5C6A11}
AppName=POS Platform
AppVersion={#InstallerVersion}
AppPublisher=POS Platform
AppPublisherURL=https://github.com/AbdessamadLa/PosO
DefaultDirName={autopf}\POS Platform
DefaultGroupName=POS Platform
DisableProgramGroupPage=yes
PrivilegesRequired=admin
ArchitecturesInstallIn64BitMode=x64
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
CloseApplications=force
UninstallDisplayName=POS Platform
OutputBaseFilename=pos-platform-setup

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Dirs]
Name: "{commonappdata}\POS Platform\pgdata"
Name: "{commonappdata}\POS Platform\logs"
Name: "{commonappdata}\POS Platform\backups"

[Files]
Source: "payload\staged\runtime\node\*"; DestDir: "{app}\runtime\node"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "payload\staged\runtime\pgsql\*"; DestDir: "{app}\runtime\pgsql"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "payload\staged\api\*"; DestDir: "{app}\api"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "payload\staged\web\*"; DestDir: "{app}\web"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "payload\staged\pos\*"; DestDir: "{app}\pos"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "payload\staged\kitchen\*"; DestDir: "{app}\kitchen"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "payload\staged\pos-desktop\POS Platform.exe"; DestDir: "{app}\pos-desktop"; Flags: ignoreversion
Source: "payload\staged\migrations\*"; DestDir: "{app}\migrations"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "payload\staged\sql\*"; DestDir: "{app}\sql"; Flags: ignoreversion
Source: "payload\staged\scripts\initialize.ps1"; DestDir: "{app}\scripts"; Flags: ignoreversion
Source: "payload\staged\config\installer.env"; DestDir: "{app}\config"; Flags: ignoreversion
Source: "payload\staged\winsw\*"; DestDir: "{app}\winsw"; Flags: ignoreversion

[Icons]
Name: "{group}\POS Terminal"; Filename: "{app}\pos-desktop\POS Platform.exe"
Name: "{group}\Uninstall POS Platform"; Filename: "{uninstallexe}"

[Run]
Filename: "powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -File ""{app}\scripts\initialize.ps1"" -Root ""{app}"""; Flags: runhidden; StatusMsg: "Initializing local database..."
Filename: "{app}\winsw\WinSW-x64.exe"; Parameters: "install ""{app}\winsw\pos-postgres.xml"""; Flags: runhidden; StatusMsg: "Installing database service..."
Filename: "{app}\winsw\WinSW-x64.exe"; Parameters: "install ""{app}\winsw\pos-api.xml"""; Flags: runhidden; StatusMsg: "Installing API service..."
Filename: "net.exe"; Parameters: "start POSPostgreSQL"; Flags: runhidden; StatusMsg: "Starting database service..."
Filename: "net.exe"; Parameters: "start POSApi"; Flags: runhidden; StatusMsg: "Starting API service..."

[UninstallRun]
Filename: "{app}\winsw\WinSW-x64.exe"; Parameters: "stop POSApi"; Flags: runhidden; RunOnceId: "StopPOSApi"
Filename: "{app}\winsw\WinSW-x64.exe"; Parameters: "uninstall POSApi"; Flags: runhidden; RunOnceId: "RemovePOSApi"
Filename: "{app}\winsw\WinSW-x64.exe"; Parameters: "stop POSPostgreSQL"; Flags: runhidden; RunOnceId: "StopPOSPostgreSQL"
Filename: "{app}\winsw\WinSW-x64.exe"; Parameters: "uninstall POSPostgreSQL"; Flags: runhidden; RunOnceId: "RemovePOSPostgreSQL"
