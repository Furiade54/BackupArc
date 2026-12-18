import { promises as fs } from 'node:fs';
import type { ForgeConfig } from '@electron-forge/shared-types';
import { VitePlugin } from '@electron-forge/plugin-vite';
import { FusesPlugin } from '@electron-forge/plugin-fuses';
import { FuseV1Options, FuseVersion } from '@electron/fuses';

const iconosPorPlataforma: Record<string, string> = {
  win32: 'assets/icons/win/icon',
  darwin: 'assets/icons/mac/icon',
  linux: 'assets/icons/png',
};

// UI del MSI con un paso para elegir el alcance de la instalación:
// - Solo para el usuario actual: instala en LocalAppData y el acceso directo
//   queda en el escritorio del usuario (DesktopFolder con ALLUSERS vacío).
// - Para todos los usuarios: instala en Program Files y el acceso directo
//   queda en el escritorio público (DesktopFolder con ALLUSERS=1).
const UI_MSI = `
    <Property Id="ApplicationFolderName" Value="BackupArc" />
    <Property Id="ALCANCE_INSTALACION" Value="perMachine" />
    <UI Id="UserInterface">
      <TextStyle Id="WixUI_Font_Normal" FaceName="Tahoma" Size="8" />
      <TextStyle Id="WixUI_Font_Bigger" FaceName="Tahoma" Size="12" />
      <TextStyle Id="WixUI_Font_Title" FaceName="Tahoma" Size="9" Bold="yes" />
      <Property Id="DefaultUIFont" Value="WixUI_Font_Normal" />
      <Property Id="WixUI_Mode" Value="FeatureTree" />

      <Dialog Id="AlcanceInstalacionDlg" Width="370" Height="270" Title="Alcance de la instalación">
        <Control Id="BannerBitmap" Type="Bitmap" X="0" Y="0" Width="370" Height="44" TabSkip="no" Text="WixUI_Bmp_Banner" />
        <Control Id="BannerLine" Type="Line" X="0" Y="44" Width="370" Height="0" />
        <Control Id="BottomLine" Type="Line" X="0" Y="234" Width="370" Height="0" />
        <Control Id="Title" Type="Text" X="15" Y="6" Width="300" Height="15" Transparent="yes" NoPrefix="yes" Text="Alcance de la instalación" />
        <Control Id="Description" Type="Text" X="25" Y="52" Width="325" Height="20" Transparent="yes" NoPrefix="yes" Text="Selecciona para quién se instalará BackupArc." />
        <Control Id="Alcance" Type="RadioButtonGroup" X="20" Y="78" Width="330" Height="120" Property="ALCANCE_INSTALACION">
          <RadioButtonGroup Property="ALCANCE_INSTALACION">
            <RadioButton Value="perUser" X="0" Y="0" Width="320" Height="18" Text="Solo para el usuario actual" />
            <RadioButton Value="perMachine" X="0" Y="55" Width="320" Height="18" Text="Para todos los usuarios" />
          </RadioButtonGroup>
        </Control>
        <Control Id="DescPerUser" Type="Text" X="33" Y="100" Width="305" Height="32" NoPrefix="yes" Text="Instala BackupArc solo para el usuario actual. El acceso directo se crea únicamente en su escritorio." />
        <Control Id="DescPerMachine" Type="Text" X="33" Y="155" Width="305" Height="32" NoPrefix="yes" Text="Instala BackupArc para todos los usuarios del equipo. El acceso directo se crea en el escritorio público." />
        <Control Id="Back" Type="PushButton" X="180" Y="243" Width="56" Height="17" Text="!(loc.WixUIBack)" />
        <Control Id="Next" Type="PushButton" X="236" Y="243" Width="56" Height="17" Default="yes" Text="!(loc.WixUINext)" />
        <Control Id="Cancel" Type="PushButton" X="304" Y="243" Width="56" Height="17" Cancel="yes" Text="!(loc.WixUICancel)">
          <Publish Event="SpawnDialog" Value="CancelDlg">1</Publish>
        </Control>
      </Dialog>

      <DialogRef Id="ErrorDlg" />
      <DialogRef Id="FatalError" />
      <DialogRef Id="FilesInUse" />
      <DialogRef Id="MsiRMFilesInUse" />
      <DialogRef Id="PrepareDlg" />
      <DialogRef Id="ProgressDlg" />
      <DialogRef Id="ResumeDlg" />
      <DialogRef Id="UserExit" />
      <Publish Dialog="ExitDialog" Control="Finish" Event="EndDialog" Value="Return" Order="999">1</Publish>
      <Publish Dialog="WelcomeDlg" Control="Next" Event="NewDialog" Value="AlcanceInstalacionDlg">NOT Installed</Publish>
      <Publish Dialog="WelcomeDlg" Control="Next" Event="NewDialog" Value="VerifyReadyDlg">Installed AND PATCH</Publish>
      <Publish Dialog="AlcanceInstalacionDlg" Control="Back" Event="NewDialog" Value="WelcomeDlg" Order="1">1</Publish>
      <Publish Dialog="AlcanceInstalacionDlg" Control="Next" Property="ALLUSERS" Value="{}" Order="1">ALCANCE_INSTALACION = "perUser"</Publish>
      <Publish Dialog="AlcanceInstalacionDlg" Control="Next" Property="ALLUSERS" Value="1" Order="2">ALCANCE_INSTALACION = "perMachine"</Publish>
      <Publish Dialog="AlcanceInstalacionDlg" Control="Next" Property="MSIINSTALLPERUSER" Value="1" Order="3">ALCANCE_INSTALACION = "perUser"</Publish>
      <Publish Dialog="AlcanceInstalacionDlg" Control="Next" Property="MSIINSTALLPERUSER" Value="0" Order="4">ALCANCE_INSTALACION = "perMachine"</Publish>
      <Publish Dialog="AlcanceInstalacionDlg" Control="Next" Property="APPLICATIONFOLDER" Value="[LocalAppDataFolder]Apps\\[ApplicationFolderName]" Order="5">ALCANCE_INSTALACION = "perUser"</Publish>
      <Publish Dialog="AlcanceInstalacionDlg" Control="Next" Property="APPLICATIONFOLDER" Value="[ProgramFiles64Folder][ApplicationFolderName]" Order="6">ALCANCE_INSTALACION = "perMachine"</Publish>
      <Publish Dialog="AlcanceInstalacionDlg" Control="Next" Event="NewDialog" Value="CustomizeDlg" Order="7">1</Publish>
      <Publish Dialog="CustomizeDlg" Control="Back" Event="NewDialog" Value="MaintenanceTypeDlg" Order="1">Installed</Publish>
      <Publish Dialog="CustomizeDlg" Control="Back" Event="NewDialog" Value="AlcanceInstalacionDlg" Order="2">NOT Installed</Publish>
      <Publish Dialog="CustomizeDlg" Control="Next" Event="NewDialog" Value="VerifyReadyDlg">1</Publish>
      <Publish Dialog="VerifyReadyDlg" Control="Back" Event="NewDialog" Value="CustomizeDlg" Order="1">NOT Installed OR WixUI_InstallMode = "Change"</Publish>
      <Publish Dialog="VerifyReadyDlg" Control="Back" Event="NewDialog" Value="MaintenanceTypeDlg" Order="2">Installed AND NOT PATCH</Publish>
      <Publish Dialog="VerifyReadyDlg" Control="Back" Event="NewDialog" Value="WelcomeDlg" Order="3">Installed AND PATCH</Publish>
      <Publish Dialog="MaintenanceWelcomeDlg" Control="Next" Event="NewDialog" Value="MaintenanceTypeDlg">1</Publish>
      <Publish Dialog="MaintenanceTypeDlg" Control="ChangeButton" Event="NewDialog" Value="CustomizeDlg">1</Publish>
      <Publish Dialog="MaintenanceTypeDlg" Control="RepairButton" Event="NewDialog" Value="VerifyReadyDlg">1</Publish>
      <Publish Dialog="MaintenanceTypeDlg" Control="RemoveButton" Event="NewDialog" Value="VerifyReadyDlg">1</Publish>
      <Publish Dialog="MaintenanceTypeDlg" Control="Back" Event="NewDialog" Value="MaintenanceWelcomeDlg">1</Publish>
    </UI>
    <UIRef Id="WixUI_Common" />
`;

const config: ForgeConfig = {
  packagerConfig: {
    asar: true,
    icon: iconosPorPlataforma[process.platform] ?? 'assets/icons/png',
    // Los iconos se copian fuera del asar para que la bandeja del sistema
    // pueda cargarlos en la aplicación empaquetada.
    extraResource: ['assets/icons'],
    // El plugin de Vite ignora todo salvo .vite; conservamos node_modules
    // porque mssql y dotenv se cargan como dependencias externas.
    ignore: (archivo: string) => {
      if (!archivo) {
        return false;
      }

      return !(
        archivo.startsWith('/.vite') ||
        archivo.startsWith('/node_modules') ||
        archivo.startsWith('/assets/icons')
      );
    },
  },
  rebuildConfig: {},
  makers: [
    {
      name: '@electron-forge/maker-squirrel',
      config: {},
    },
    {
      name: '@electron-forge/maker-wix',
      config: {
        name: 'BackupArc',
        exe: 'backuparc.exe',
        manufacturer: 'BackupArc',
        description: 'BackupArc 2.0 - Gestion de respaldos de SQL Server',
        icon: 'assets/icons/win/icon.ico',
        shortcutName: 'BackupArc',
        ui: { chooseDirectory: true, template: UI_MSI },
        // Identifica el producto entre versiones: sin este GUID fijo,
        // electron-wix-msi genera uno aleatorio en cada compilación y cada
        // versión se instala al lado de las anteriores. No debe cambiarse.
        upgradeCode: '7f3c1e2a-5b64-4d9a-9c8e-1a2b3c4d5e6f',
        beforeCreate: async (creator) => {
          // El diálogo de alcance cambia la carpeta de instalación según la
          // elección (LocalAppData para el usuario actual o Program Files para
          // todos). electron-wix-msi fija el Id APPLICATIONROOTDIRECTORY; se
          // renombra a APPLICATIONFOLDER para que el property lo redirija.
          const creador = creator as unknown as {
            createWxs: () => Promise<{ wxsContent: string; wxsFile: string }>;
          };
          const crearWxsOriginal = creador.createWxs.bind(creador);

          creador.createWxs = async () => {
            const resultado = await crearWxsOriginal();
            const wxsContent = resultado.wxsContent.replaceAll(
              'APPLICATIONROOTDIRECTORY',
              'APPLICATIONFOLDER',
            );

            await fs.writeFile(resultado.wxsFile, wxsContent, 'utf8');

            return { ...resultado, wxsContent };
          };
        },
      },
    },
    {
      name: '@electron-forge/maker-zip',
      config: {},
      platforms: ['darwin'],
    },
  ],
  plugins: [
    new VitePlugin({
      build: [
        {
          entry: 'src/main/index.ts',
          config: 'vite.main.config.ts',
          target: 'main',
        },
        {
          entry: 'src/preload/index.ts',
          config: 'vite.preload.config.ts',
          target: 'preload',
        },
      ],
      renderer: [
        {
          name: 'main_window',
          config: 'vite.renderer.config.ts',
        },
      ],
    }),
    new FusesPlugin({
      version: FuseVersion.V1,
      [FuseV1Options.RunAsNode]: false,
      [FuseV1Options.EnableCookieEncryption]: true,
      [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
      [FuseV1Options.EnableNodeCliInspectArguments]: false,
      [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: true,
      [FuseV1Options.OnlyLoadAppFromAsar]: true,
    }),
  ],
};

export default config;
