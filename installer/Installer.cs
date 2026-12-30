using System;
using System.Diagnostics;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Markup;
using System.Windows.Media;
using System.Text.RegularExpressions;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Windows.Interop;
using Microsoft.Win32;

public static class Installer
{
    const string Payload = "msimg32.dll";
    const string Original = "msimg32.dll.NiceNCM.bak";
    enum Operation { Install, AutoUpdate, Uninstall, Restore }

    [DllImport("dwmapi.dll")]
    static extern int DwmSetWindowAttribute(IntPtr hwnd, int attribute, ref int value, int size);

    static void ConfigureFrame(Window window)
    {
        // WindowChrome keeps the system frame for the shadow. Older Windows
        // versions ignore unsupported DWM attributes and keep their default frame.
        const int DWMWA_USE_IMMERSIVE_DARK_MODE = 20;
        const int DWMWA_WINDOW_CORNER_PREFERENCE = 33;
        int dark = 1, round = 2;
        var hwnd = new WindowInteropHelper(window).Handle;
        DwmSetWindowAttribute(hwnd, DWMWA_USE_IMMERSIVE_DARK_MODE, ref dark, sizeof(int));
        DwmSetWindowAttribute(hwnd, DWMWA_WINDOW_CORNER_PREFERENCE, ref round, sizeof(int));
    }

    static bool X64(string path)
    {
        using (var reader = new BinaryReader(File.OpenRead(path)))
        {
            if (reader.ReadUInt16() != 0x5A4D) return false;
            reader.BaseStream.Position = 60;
            reader.BaseStream.Position = reader.ReadUInt32();
            return reader.ReadUInt32() == 0x4550 && reader.ReadUInt16() == 0x8664;
        }
    }

    public static bool Valid(string dir)
    {
        try
        {
            if (String.IsNullOrWhiteSpace(dir) || !Path.IsPathRooted(dir)) return false;
            var folder = new DirectoryInfo(dir);
            if (folder.FullName.StartsWith(@"\\") || folder.Parent == null) return false;
            for (var p = folder; p != null; p = p.Parent)
                if (p.FullName.Equals(Environment.GetFolderPath(Environment.SpecialFolder.Windows),
                    StringComparison.OrdinalIgnoreCase) || (p.Attributes & FileAttributes.ReparsePoint) != 0)
                    return false;
            return X64(Path.Combine(dir, "cloudmusic.exe")) && X64(Path.Combine(dir, "cloudmusic.dll"));
        }
        catch (Exception) { return false; }
    }

    public static string Detect()
    {
        foreach (var hive in new[] { Registry.CurrentUser, Registry.LocalMachine })
        foreach (string prefix in new[] { @"Software\", @"Software\WOW6432Node\" })
        {
            try
            {
                using (var key = hive.OpenSubKey(prefix + @"NetEase\CloudMusic"))
                {
                    if (key == null) continue;
                    foreach (string name in new[] { "install_dir", "InstallPath", "InstallLocation" })
                    {
                        string dir = Convert.ToString(key.GetValue(name)).Trim().Trim('"');
                        if (Valid(dir)) return Path.GetFullPath(dir);
                    }
                }
                using (var key = hive.OpenSubKey(prefix + @"Microsoft\Windows\CurrentVersion\Uninstall\网易云音乐"))
                {
                    if (key != null)
                    {
                        foreach (string name in new[] { "InstallLocation", "DisplayIcon" })
                        {
                            string raw = Convert.ToString(key.GetValue(name)).Trim().Trim('"');
                            if (string.IsNullOrEmpty(raw)) continue;
                            int comma = raw.IndexOf(',');
                            if (comma > 0) raw = raw.Substring(0, comma).Trim().Trim('"');
                            string dir = raw.EndsWith(".exe", StringComparison.OrdinalIgnoreCase) ? Path.GetDirectoryName(raw) : raw;
                            if (Valid(dir)) return Path.GetFullPath(dir);
                        }
                    }
                }
            }
            catch (UnauthorizedAccessException) {}
            catch (System.Security.SecurityException) {}
        }
        foreach (var root in new[] { Environment.SpecialFolder.ProgramFiles,
            Environment.SpecialFolder.ProgramFilesX86, Environment.SpecialFolder.LocalApplicationData })
        {
            string dir = Path.Combine(Environment.GetFolderPath(root), @"NetEase\CloudMusic");
            if (Valid(dir)) return dir;
        }
        foreach (string drive in new[] { "D:\\", "E:\\" })
        {
            foreach (string rel in new[] { @"Program Files\NetEase\CloudMusic", @"NetEase\CloudMusic", @"CloudMusic" })
            {
                string dir = Path.Combine(drive, rel);
                if (Valid(dir)) return dir;
            }
        }
        return "";
    }

    // An install-local marker, never a machine-wide preference. Do not follow
    // links, overwrite files, delete directory contents or stop a running client.
    const string SafeModeMarker = "NiceNCM.safe-mode";

    static bool ReadSafeMode(string dir)
    {
        var marker = Path.Combine(dir, SafeModeMarker);
        FileAttributes attrs;
        try { attrs = File.GetAttributes(marker); }
        catch (FileNotFoundException) { return false; }
        if ((attrs & FileAttributes.Directory) == 0 || (attrs & FileAttributes.ReparsePoint) != 0)
            throw new IOException("安全模式标记不是普通目录。已保留原项，请手动检查：" + marker);
        return true;
    }

    static void SetSafeMode(string dir, bool enabled)
    {
        if (!Valid(dir)) throw new IOException("请选择有效的 64 位网易云音乐目录。");
        if (ReadSafeMode(dir) == enabled) return;
        string path = Path.Combine(dir, SafeModeMarker);
        if (enabled) Directory.CreateDirectory(path);
        else Directory.Delete(path, false); // Refuse to remove a nonempty marker.
        if (ReadSafeMode(dir) != enabled) throw new IOException("启动模式未成功保存，请刷新后重试。");
    }

    // Older releases have the same package version during local development.
    // Look for the actual native marker rather than comparing version numbers.
    static bool SupportsSafeMode(byte[] image)
    {
        byte[] sig = System.Text.Encoding.Unicode.GetBytes(SafeModeMarker + "\0");
        for (int i = 0; i <= image.Length - sig.Length; ++i)
        {
            if (image[i] != sig[0]) continue;
            int j = 1;
            while (j < sig.Length && image[i+j] == sig[j]) ++j;
            if (j == sig.Length) return true;
        }
        return false;
    }

    public static string Install(string dir) { return Apply(dir, Operation.Install, null, false); }

    // Only act on the selected installation in the current desktop session.
    static bool ProcessHasExited(Process process)
    {
        try { return process.HasExited; }
        catch (InvalidOperationException) { return true; }
        catch (System.ComponentModel.Win32Exception) { return false; }
    }

    static bool ClientRunning(string exe, Action<Process> action = null)
    {
        bool found = false;
        int session;
        using (var self = Process.GetCurrentProcess()) session = self.SessionId;
        var clients = Process.GetProcessesByName("cloudmusic");
        try
        {
            foreach (var client in clients)
            {
                try
                {
                    if (ProcessHasExited(client) || client.SessionId != session) continue;
                    var module = client.MainModule;
                    if (module == null) throw new IOException("无法确认网易云音乐路径，请先退出客户端。");
                    if (!String.Equals(module.FileName, exe, StringComparison.OrdinalIgnoreCase)) continue;
                    found = true;
                    if (action != null) action(client);
                }
                catch (Exception ex)
                {
                    if (!(ex is InvalidOperationException || ex is System.ComponentModel.Win32Exception)) throw;
                    if (!ProcessHasExited(client))
                        throw new IOException("无法操作网易云音乐，请从托盘退出客户端后重试。", ex);
                }
            }
        }
        finally { foreach (var client in clients) client.Dispose(); }
        return found;
    }

    static bool WaitForExit(string exe)
    {
        var timer = Stopwatch.StartNew();
        while (ClientRunning(exe))
        {
            if (timer.ElapsedMilliseconds >= 4000) return false;
            System.Threading.Thread.Sleep(150);
        }
        return true;
    }

    static void CloseClient(string dir, Action<double> progress, bool forceIfStillRunning)
    {
        string exe = Path.GetFullPath(Path.Combine(dir, "cloudmusic.exe"));
        if (!ClientRunning(exe)) return;
        if (progress != null) progress(0.5);
        ClientRunning(exe, client => client.CloseMainWindow());
        if (WaitForExit(exe)) return;
        if (!forceIfStillRunning)
            throw new IOException("网易云音乐仍在运行，未更改文件。请从托盘退出后重试。");
        ClientRunning(exe, client => client.Kill());
        if (!WaitForExit(exe)) throw new IOException("网易云音乐尚未退出，未更改文件。");
    }

    static void RetryFileOp(Action operation)
    {
        for (int attempt = 0; ; ++attempt)
        {
            try { operation(); return; }
            catch (Exception ex)
            {
                if (!(ex is IOException || ex is UnauthorizedAccessException) || attempt >= 5) throw;
                System.Threading.Thread.Sleep(200);
            }
        }
    }

    static byte[] ReadRegularFile(string path, int limit = 64 * 1024 * 1024)
    {
        FileAttributes attrs;
        try { attrs = File.GetAttributes(path); }
        catch (FileNotFoundException) { return null; }
        if ((attrs & (FileAttributes.Directory | FileAttributes.ReparsePoint)) != 0 || new FileInfo(path).Length > limit)
            throw new IOException("文件异常，已取消操作。请检查 " + Path.GetFileName(path));
        return File.ReadAllBytes(path);
    }

    static byte[] Fingerprint(byte[] bytes)
    {
        using (var hash = SHA256.Create())
            return Encoding.ASCII.GetBytes(BitConverter.ToString(hash.ComputeHash(bytes)).Replace("-", ""));
    }

    // Keep the original file directly usable outside the installer. Never
    // replace a pre-existing backup, even if its checksum is missing or broken.
    static void SaveNew(string path, byte[] data)
    {
        using (var file = new FileStream(path, FileMode.CreateNew, FileAccess.Write, FileShare.None))
        {
            file.Write(data, 0, data.Length);
            file.Flush(true);
        }
    }

    static byte[] ReadOriginal(string dir)
    {
        string path = Path.Combine(dir, Original);
        byte[] bytes = ReadRegularFile(path), digest = ReadRegularFile(path + ".sha256", 64);
        if (bytes == null && digest == null) return null;
        if (bytes == null || digest == null || !Fingerprint(bytes).SequenceEqual(digest))
            throw new IOException("安装前的备份不完整或已被修改，无法还原。");
        return bytes;
    }

    static void BackupOriginal(string dir, byte[] existing)
    {
        string path = Path.Combine(dir, Original);
        byte[] saved = ReadRegularFile(path), digest = ReadRegularFile(path + ".sha256", 64);
        if ((saved != null && !saved.SequenceEqual(existing)) ||
            (digest != null && !digest.SequenceEqual(Fingerprint(existing))))
            throw new IOException("已有不同的备份，未替换原文件。请先将 " + Original + " 和对应的 .sha256 文件移到其他目录。");
        if (saved == null) SaveNew(path, existing);
        if (digest == null) SaveNew(path + ".sha256", Fingerprint(existing));
        if (!existing.SequenceEqual(ReadOriginal(dir)))
            throw new IOException("备份校验失败，未替换原文件。");
    }

    static void CheckUnchanged(string dir, byte[] expected)
    {
        if (!Valid(dir)) throw new IOException("客户端目录已变化，请重新选择。");
        byte[] current = ReadRegularFile(Path.Combine(dir, Payload));
        if (expected == null ? current != null : current == null || !expected.SequenceEqual(current))
            throw new IOException("目标文件已变化，请重新选择客户端目录后重试。");
    }

    static string ApplyFiles(string dir, Operation operation, Action<double> progress, bool forceIfStillRunning)
    {
        if (!Valid(dir)) throw new IOException("请选择有效的 64 位网易云音乐目录。");
        string target = Path.Combine(dir, Payload);
        byte[] existing = ReadRegularFile(target);
        bool update = existing != null;
        bool ours = update && VersionOf(existing) != null;
        bool remove = operation == Operation.Uninstall, restore = operation == Operation.Restore;
        if (remove && !ours) throw new IOException("无法确认文件属于 NiceNCM，已取消卸载。");
        if (operation == Operation.AutoUpdate && !ours)
            throw new IOException("未找到已安装的 NiceNCM，已取消自动更新。");
        byte[] bytes = null;
        if (restore)
        {
            if (update && !ours) throw new IOException("发现其他同名文件，已取消还原。");
            bytes = ReadOriginal(dir);
            if (bytes == null) throw new IOException("未找到安装前的备份。");
        }
        else if (!remove)
        {
            using (var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream(Payload))
            using (var buffer = new MemoryStream())
            {
                stream.CopyTo(buffer);
                bytes = buffer.ToArray();
            }
            if (update && existing.SequenceEqual(bytes)) return "已安装相同版本，无需更新。";
            if (update && !ours) BackupOriginal(dir, existing);
        }
        if (progress != null) progress(0.35);
        CloseClient(dir, progress, forceIfStillRunning);

        if (progress != null) progress(0.65);
        if (remove)
        {
            RetryFileOp(() => { CheckUnchanged(dir, existing); File.Delete(target); });
            return "卸载成功，已保留设置。";
        }
        if (!restore) Directory.CreateDirectory(Path.Combine(dir, "NiceNCM", "Plugins"));
        string temp = Path.Combine(dir, Path.GetRandomFileName());
        bool created = false;
        try
        {
            using (var file = File.Open(temp, FileMode.CreateNew, FileAccess.Write))
            {
                created = true;
                file.Write(bytes, 0, bytes.Length);
            }
            if ((!restore && !X64(temp)) || !File.ReadAllBytes(temp).SequenceEqual(bytes))
                throw new IOException("安装文件校验失败。");
            RetryFileOp(() => {
                CheckUnchanged(dir, existing);
                if (update && !ours)
                {
                    byte[] original = ReadOriginal(dir);
                    if (original == null || !existing.SequenceEqual(original))
                        throw new IOException("备份已变化，未替换原文件。");
                }
                if (update) File.Replace(temp, target, null); else File.Move(temp, target);
            });
        }
        finally { if (created && File.Exists(temp)) File.Delete(temp); }
        return restore ? "已还原安装前的文件，备份和设置已保留。请手动启动网易云音乐。" : null;
    }

    static string Apply(string dir, Operation operation, Action<double> progress, bool forceIfStillRunning)
    {
        string result = ApplyFiles(dir, operation, progress, forceIfStillRunning);
        if (result != null) return result;
        try
        {
            string exe = Path.GetFullPath(Path.Combine(dir, "cloudmusic.exe"));
            if (ClientRunning(exe)) return "安装成功，网易云音乐已在运行。";
            // Ask the desktop shell to launch the player in the signed-in user's session.
            string windows = Environment.GetFolderPath(Environment.SpecialFolder.Windows);
            using (var shell = Process.Start(new ProcessStartInfo(Path.Combine(windows, "explorer.exe"), "\"" + exe + "\"") {
                WorkingDirectory = windows, UseShellExecute = false
            }))
            {
                if (shell != null && WaitForStart(exe)) return "安装成功，已启动网易云音乐。";
                return "安装成功，若网易云音乐未启动，请手动打开。";
            }
        }
        catch (Exception)
        {
            return "安装成功，自动启动失败，请手动打开网易云音乐。";
        }
    }

    static bool WaitForStart(string exe)
    {
        for (int i = 0; i < 15; ++i)
        {
            System.Threading.Thread.Sleep(200);
            if (ClientRunning(exe)) return true;
        }
        return false;
    }

    static string VersionOf(byte[] data)
    {
        var match = Regex.Match(System.Text.Encoding.ASCII.GetString(data),
            @"""slug"":""NiceNCM"",""version"":""([0-9]+\.[0-9]+\.[0-9]+)""");
        return match.Success ? match.Groups[1].Value : null;
    }

    public static Window CreateWindow(string initialDir = null, bool autoUpdate = false)
    {
        Window window;
        var assembly = Assembly.GetExecutingAssembly();
        using (var stream = assembly.GetManifestResourceStream("Window.xaml"))
            window = (Window)XamlReader.Load(stream);
        using (var icon = assembly.GetManifestResourceStream("NiceNCM.ico"))
            window.Icon = System.Windows.Media.Imaging.BitmapFrame.Create(icon,
                System.Windows.Media.Imaging.BitmapCreateOptions.None,
                System.Windows.Media.Imaging.BitmapCacheOption.OnLoad);
        window.SourceInitialized += delegate { ConfigureFrame(window); };
        ((Button)window.FindName("MinimizeButton")).Click += delegate { SystemCommands.MinimizeWindow(window); };
        ((Button)window.FindName("CloseButton")).Click += delegate { SystemCommands.CloseWindow(window); };
        byte[] package;
        using (var stream = assembly.GetManifestResourceStream(Payload))
        using (var buffer = new MemoryStream())
        {
            stream.CopyTo(buffer);
            package = buffer.ToArray();
        }
        string version = VersionOf(package);
        ((TextBlock)window.FindName("Package")).Text = version ?? "未知";
        var installed = (TextBlock)window.FindName("Installed");
        var folder = (TextBlock)window.FindName("Folder");
        var client = (TextBlock)window.FindName("Client");
        var status = (TextBlock)window.FindName("Status");
        var browse = (Button)window.FindName("Browse");
        var install = (Button)window.FindName("Install");
        var remove = (Button)window.FindName("Remove");
        var safe = (Button)window.FindName("SafeMode");
        var restore = (Button)window.FindName("RestoreOriginal");
        bool nextSafe = true, currentSupportsSafeMode = false;
        var bar = (Border)window.FindName("Bar");
        Action<double> progress = value => bar.RenderTransform = new ScaleTransform(value, 1);
        bool validInitial = Valid(initialDir);
        string dir = validInitial ? Path.GetFullPath(initialDir) : autoUpdate ? "" : Detect();
        Action refresh = delegate {
            progress(0);
            currentSupportsSafeMode = false;
            install.IsEnabled = remove.IsEnabled = safe.IsEnabled = restore.IsEnabled = false;
            restore.Visibility = Visibility.Collapsed;
            safe.Content = "进入安全模式（下次启动原版）";
            install.Content = "安装";
            installed.Text = client.Text = "—";
            folder.Text = dir;
            folder.ToolTip = string.IsNullOrEmpty(dir) ? null : dir;
            if (!Valid(dir))
            {
                folder.Text = "请选择 cloudmusic.exe";
                status.Text = "未找到 64 位网易云音乐，请点击「浏览」。";
                return;
            }
            try
            {
                client.Text = FileVersionInfo.GetVersionInfo(Path.Combine(dir,"cloudmusic.exe")).FileVersion ?? "未知";
                string target = Path.Combine(dir, Payload);
                byte[] contents = ReadRegularFile(target);
                bool found = contents != null;
                var current = contents ?? new byte[0];
                string old = VersionOf(current);
                installed.Text = old ?? (found ? "已有同名文件" : "未安装");
                bool same = package.SequenceEqual(current);
                remove.IsEnabled = old != null;
                install.IsEnabled = !same;
                install.Content = same ? "已安装" : old == null ? (found ? "备份并安装" : "安装") : old == version ? "重装" :
                    version == null ? "安装" : new Version(old) > new Version(version) ? "回退版本" : "更新";
                status.Text = same ? "当前文件与安装包一致。" :
                    !found ? "安装时将关闭网易云音乐，成功后自动启动。" :
                    old == null ? "发现其他插件的同名文件。安装前会自动备份，可在此还原。" :
                    old == version ? "版本号相同，文件内容不同。重装将直接替换原文件。" :
                    "将自动关闭网易云音乐并替换原文件。";
                if (same) progress(1);
                try
                {
                    bool on = ReadSafeMode(dir);
                    bool supported = same || (old != null && SupportsSafeMode(current));
                    nextSafe = !on;
                    currentSupportsSafeMode = supported;
                    safe.IsEnabled = old != null || on;
                    safe.Content = on ? "退出安全模式（恢复主题和插件）" : "进入安全模式（下次启动原版）";
                    if (on) status.Text = supported ? "安全模式已开启。完全退出并重新启动后只加载原版。" :
                        "已保留安全模式标记。请安装支持此功能的 NiceNCM，或退出安全模式。";
                    else if (old != null && !supported)
                    {
                        safe.Content = "预设安全模式（安装本版后生效）";
                        status.Text += " 可先预设安全模式，再点击安装或更新。";
                    }
                }
                catch (Exception ex) { safe.IsEnabled = false; status.Text = ex.Message; }
                if (!found || old != null)
                {
                    try
                    {
                        if (ReadOriginal(dir) != null)
                        {
                            restore.Content = found ? "卸载并还原安装前的文件" : "还原安装前的文件";
                            restore.Visibility = Visibility.Visible;
                            restore.IsEnabled = true;
                        }
                    }
                    catch (Exception) { status.Text += " 安装前的备份无法核对，已停用还原。"; }
                }
            }
            catch (Exception ex) { status.Text = ex.Message; install.IsEnabled = remove.IsEnabled = false; }
        };
        browse.Click += delegate {
            var picker = new OpenFileDialog { Filter = "网易云音乐|cloudmusic.exe" };
            if (!string.IsNullOrEmpty(dir) && Directory.Exists(dir)) picker.InitialDirectory = dir;
            if (picker.ShowDialog(window) != true) return;
            string selected = Path.GetDirectoryName(picker.FileName);
            if (!Valid(selected)) { MessageBox.Show(window, "请选择 64 位网易云音乐所在目录。"); return; }
            dir = selected;
            refresh();
        };
        bool busy = false;
        safe.Click += delegate {
            if (busy || !safe.IsEnabled) return;
            bool enable = nextSafe;
            try
            {
                SetSafeMode(dir, enable);
                refresh();
                status.Text = enable ? (currentSupportsSafeMode ? "安全模式已开启。请从托盘完全退出网易云音乐，再启动原版。" :
                    "已预设安全模式；当前旧版不会生效。请安装本版，自动重启后将使用原版。") :
                    "安全模式已退出。请完全退出后重新启动，原有主题、插件设置将恢复生效。";
            }
            catch (Exception ex) { refresh(); status.Text = "未切换启动模式：" + ex.Message; }
        };
        window.Closing += (sender, e) => e.Cancel = busy;
        bool autoCloseOnSuccess = false;
        RoutedEventHandler run = async delegate(object sender, RoutedEventArgs args) {
            if (busy || !((Button)sender).IsEnabled) return;
            bool uninstall = sender == remove;
            bool restoring = sender == restore;
            if (uninstall && MessageBox.Show(window, "确定卸载 NiceNCM？设置和已有备份会保留。",
                window.Title, MessageBoxButton.YesNo, MessageBoxImage.Question, MessageBoxResult.No) != MessageBoxResult.Yes) return;
            if (restoring && MessageBox.Show(window,
                "确定还原安装前的 msimg32.dll？这会关闭网易云音乐并移除当前的 NiceNCM，保留备份和设置。请只还原你信任的文件。",
                window.Title, MessageBoxButton.YesNo, MessageBoxImage.Question, MessageBoxResult.No) != MessageBoxResult.Yes) return;
            Operation operation = restoring ? Operation.Restore : uninstall ? Operation.Uninstall :
                autoCloseOnSuccess ? Operation.AutoUpdate : Operation.Install;
            busy = true;
            browse.IsEnabled = install.IsEnabled = remove.IsEnabled = safe.IsEnabled = restore.IsEnabled = false;
            string message = restoring ? "正在还原…" : uninstall ? "正在卸载…" : "正在安装…";
            status.Text = message;
            progress(0.1);
            bool succeeded = false;
            try
            {
                string result = await System.Threading.Tasks.Task.Run(() =>
                    Apply(dir, operation, value => window.Dispatcher.Invoke(() => {
                        progress(value);
                        if (value == 0.5) status.Text = "检测到网易云音乐正在运行，正在关闭…";
                        if (value == 0.65) status.Text = message;
                    }), forceIfStillRunning: true));
                refresh();
                progress(1);
                status.Text = result;
                succeeded = true;
            }
            catch (Exception ex)
            {
                refresh();
                status.Text = ex is UnauthorizedAccessException ? "无法写入，请确认网易云音乐已完全退出，并检查安装目录权限或杀软拦截。" : ex.Message;
                progress(0);
            }
            finally { busy = false; browse.IsEnabled = true; autoCloseOnSuccess = false; }
            if (succeeded && operation == Operation.AutoUpdate)
            {
                await System.Threading.Tasks.Task.Delay(1500);
                if (!busy && window.IsVisible) window.Close();
            }
        };
        install.Click += run;
        remove.Click += run;
        restore.Click += run;
        refresh();
        if (autoUpdate)
        {
            window.ContentRendered += delegate {
                if (!busy && validInitial && install.IsEnabled && remove.IsEnabled)
                {
                    autoCloseOnSuccess = true;
                    run(install, new RoutedEventArgs());
                }
            };
        }
        return window;
    }

    [STAThread]
    static void Main(string[] args)
    {
        bool autoUpdate = false;
        string initialDir = null;
        if (args != null)
        {
            for (int i = 0; i < args.Length; ++i)
            {
                if (string.Equals(args[i], "--auto-update", StringComparison.OrdinalIgnoreCase))
                {
                    autoUpdate = true;
                    if (i + 1 < args.Length && !args[i + 1].StartsWith("--", StringComparison.Ordinal))
                        initialDir = args[++i];
                }
            }
        }
        new Application().Run(CreateWindow(initialDir, autoUpdate));
    }
}


