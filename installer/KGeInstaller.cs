using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Text;
using System.Web.Script.Serialization;
using System.Windows.Forms;

namespace KGeInstaller
{
    internal static class Program
    {
        [STAThread]
        private static int Main(string[] args)
        {
            string testProfile = null, testPluginDir = null;
            foreach (string a in args)
            {
                if (a.StartsWith("--test-profile=", StringComparison.OrdinalIgnoreCase)) testProfile = a.Substring("--test-profile=".Length).Trim('"');
                if (a.StartsWith("--test-plugin-dir=", StringComparison.OrdinalIgnoreCase)) testPluginDir = a.Substring("--test-plugin-dir=".Length).Trim('"');
            }
            if (!string.IsNullOrEmpty(testProfile))
            {
                string log;
                bool ok = InstallCore(testProfile, testPluginDir, true, out log);
                try { File.WriteAllText(Path.Combine(Path.GetTempPath(), "h3director-installer-test.log"), log, new UTF8Encoding(false)); } catch { }
                return ok ? 0 : 1;
            }
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new InstallerForm());
            return 0;
        }

        public static string FindProfile()
        {
            string dshHome = Environment.GetEnvironmentVariable("DSH_HOME");
            if (!string.IsNullOrEmpty(dshHome))
            {
                string p = Path.Combine(dshHome, "profiles", "desktop");
                if (File.Exists(Path.Combine(p, "package.json"))) return p;
            }
            string home = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
            string[] candidates = new[]
            {
                Path.Combine(home, ".dsh", "profiles", "desktop"),
                Path.Combine(home, ".config", "dsh", "profiles", "desktop")
            };
            foreach (string c in candidates)
            {
                if (File.Exists(Path.Combine(c, "package.json"))) return c;
            }
            string profilesRoot = Path.Combine(home, ".dsh", "profiles");
            if (Directory.Exists(profilesRoot))
            {
                string[] dirs = Directory.GetDirectories(profilesRoot);
                if (dirs.Length == 1 && File.Exists(Path.Combine(dirs[0], "package.json"))) return dirs[0];
            }
            return null;
        }

        public static string DefaultPluginDir()
        {
            return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "KGeDirector", "plugin");
        }

        private static string RunCmd(string args)
        {
            ProcessStartInfo psi = new ProcessStartInfo("cmd.exe", args);
            psi.UseShellExecute = false;
            psi.CreateNoWindow = true;
            psi.RedirectStandardOutput = true;
            psi.RedirectStandardError = true;
            psi.StandardOutputEncoding = Encoding.UTF8;
            psi.StandardErrorEncoding = Encoding.UTF8;
            using (Process p = Process.Start(psi))
            {
                string stdout = p.StandardOutput.ReadToEnd();
                string stderr = p.StandardError.ReadToEnd();
                p.WaitForExit();
                return (stdout + "\n" + stderr).Trim();
            }
        }

        private static Dictionary<string, object> EnsureDict(Dictionary<string, object> parent, string key)
        {
            object value;
            if (parent.TryGetValue(key, out value))
            {
                Dictionary<string, object> d = value as Dictionary<string, object>;
                if (d != null) return d;
            }
            Dictionary<string, object> created = new Dictionary<string, object>();
            parent[key] = created;
            return created;
        }

        private static void ExtractPlugin(string zipResourceName, string targetDir)
        {
            if (Directory.Exists(targetDir))
            {
                string oldManifest = Path.Combine(targetDir, "package.json");
                bool ours = false;
                if (File.Exists(oldManifest))
                {
                    try {
                        string oldText = File.ReadAllText(oldManifest, Encoding.UTF8);
                        ours = oldText.IndexOf("\"name\": \"dsh-tela-h3-director\"", StringComparison.Ordinal) >= 0
                            || oldText.IndexOf("\"name\":\"dsh-tela-h3-director\"", StringComparison.Ordinal) >= 0
                            || oldText.IndexOf("\"@local/drama-director\"", StringComparison.Ordinal) >= 0;
                    } catch { }
                }
                if (!ours) throw new InvalidOperationException("目标插件目录已存在且不是一条过 · H3 导演台，为避免误删已停止安装：" + targetDir);
                Directory.Delete(targetDir, true);
            }
            Directory.CreateDirectory(targetDir);
            string root = Path.GetFullPath(targetDir);
            if (!root.EndsWith(Path.DirectorySeparatorChar.ToString())) root += Path.DirectorySeparatorChar;
            Assembly asm = Assembly.GetExecutingAssembly();
            using (Stream s = asm.GetManifestResourceStream(zipResourceName))
            {
                if (s == null) throw new InvalidOperationException("安装包内未找到插件资源：" + zipResourceName);
                using (ZipArchive zip = new ZipArchive(s, ZipArchiveMode.Read))
                {
                    foreach (ZipArchiveEntry entry in zip.Entries)
                    {
                        string name = entry.FullName.Replace('/', Path.DirectorySeparatorChar);
                        if (string.IsNullOrEmpty(name) || name.EndsWith(Path.DirectorySeparatorChar.ToString())) continue;
                        string full = Path.GetFullPath(Path.Combine(targetDir, name));
                        if (!full.StartsWith(root, StringComparison.OrdinalIgnoreCase)) throw new InvalidOperationException("安装包包含非法路径：" + entry.FullName);
                        Directory.CreateDirectory(Path.GetDirectoryName(full));
                        entry.ExtractToFile(full, true);
                    }
                }
            }
            if (!File.Exists(Path.Combine(targetDir, "package.json")) || !File.Exists(Path.Combine(targetDir, "index.js")))
                throw new InvalidOperationException("插件文件释放不完整，请重新下载安装包。");
        }

        public static bool InstallCore(string profileDir, string pluginDirOverride, bool quiet, out string log)
        {
            const string packageName = "dsh-tela-h3-director";
            const string legacyPackageName = "@local/drama-director";
            StringBuilder sb = new StringBuilder();
            try
            {
                if (string.IsNullOrEmpty(profileDir)) profileDir = FindProfile();
                if (string.IsNullOrEmpty(profileDir) || !File.Exists(Path.Combine(profileDir, "package.json")))
                    throw new InvalidOperationException("没有找到 DSH 的个人配置。请先安装 DeepSeek Harness 桌面版，并启动、登录一次后再运行本安装包。");
                string pluginDir = string.IsNullOrEmpty(pluginDirOverride) ? DefaultPluginDir() : pluginDirOverride;
                sb.AppendLine("安装目标：" + pluginDir);
                sb.AppendLine("DSH 配置：" + profileDir);
                sb.AppendLine("1/3 释放插件文件…");
                ExtractPlugin("KGePlugin.zip", pluginDir);
                sb.AppendLine("    已释放 " + Directory.GetFiles(pluginDir, "*", SearchOption.AllDirectories).Length + " 个文件。");

                sb.AppendLine("2/3 写入 DSH 配置…");
                string pkgPath = Path.Combine(profileDir, "package.json");
                string original = File.ReadAllText(pkgPath, Encoding.UTF8);
                string backup = pkgPath + ".kge-backup-" + DateTime.Now.ToString("yyyyMMdd-HHmmss");
                File.Copy(pkgPath, backup, false);
                JavaScriptSerializer ser = new JavaScriptSerializer();
                ser.MaxJsonLength = int.MaxValue;
                Dictionary<string, object> root = ser.DeserializeObject(original) as Dictionary<string, object>;
                if (root == null) throw new InvalidOperationException("DSH 配置文件格式无法识别，已停止。原文件备份在：" + backup);
                Dictionary<string, object> deps = EnsureDict(root, "dependencies");
                bool migratedDep = deps.ContainsKey(legacyPackageName);
                if (migratedDep) deps.Remove(legacyPackageName);
                deps[packageName] = "link:" + pluginDir.Replace('\\', '/');
                Dictionary<string, object> dsh = EnsureDict(root, "dsh");
                Dictionary<string, object> profile = EnsureDict(dsh, "profile");
                object[] oldBundles = profile.ContainsKey("bundles") ? profile["bundles"] as object[] : null;
                List<object> bundles = oldBundles == null ? new List<object>() : new List<object>(oldBundles);
                bool migratedBundle = false;
                bundles.RemoveAll(delegate(object b) {
                    if (string.Equals(Convert.ToString(b), legacyPackageName, StringComparison.Ordinal)) { migratedBundle = true; return true; }
                    return false;
                });
                bool inBundles = false;
                foreach (object b in bundles) if (string.Equals(Convert.ToString(b), packageName, StringComparison.Ordinal)) inBundles = true;
                if (!inBundles) bundles.Add(packageName);
                profile["bundles"] = bundles.ToArray();
                File.WriteAllText(pkgPath, ser.Serialize(root), new UTF8Encoding(false));
                sb.AppendLine("    已登记为 " + packageName + "；原配置备份：" + Path.GetFileName(backup));
                if (migratedDep || migratedBundle) sb.AppendLine("    已从旧名 @local/drama-director 自动迁移（保留模型、项目和设置）。");

                sb.AppendLine("3/3 建立本地插件链接…");
                // remove the v0.3.0 legacy junction (inside node_modules/@local)
                string legacyLink = Path.Combine(profileDir, "node_modules", "@local", "drama-director");
                if (Directory.Exists(legacyLink) || File.Exists(legacyLink))
                {
                    FileAttributes legacyAttrs = File.GetAttributes(legacyLink);
                    if ((legacyAttrs & FileAttributes.ReparsePoint) != 0) RunCmd("/c rmdir \"" + legacyLink + "\"");
                    else Directory.Delete(legacyLink, true);
                    sb.AppendLine("    已移除旧链接：" + legacyLink);
                }
                string nodeModules = Path.Combine(profileDir, "node_modules");
                Directory.CreateDirectory(nodeModules);
                string link = Path.Combine(nodeModules, packageName);
                if (Directory.Exists(link) || File.Exists(link))
                {
                    FileAttributes attrs = File.GetAttributes(link);
                    if ((attrs & FileAttributes.ReparsePoint) != 0) RunCmd("/c rmdir \"" + link + "\"");
                    else Directory.Delete(link, true);
                }
                string mk = RunCmd("/c mklink /J \"" + link + "\" \"" + pluginDir + "\"");
                if (!Directory.Exists(link) || !File.Exists(Path.Combine(link, "package.json")))
                    throw new InvalidOperationException("建立插件目录链接失败：" + mk);
                sb.AppendLine("    已链接：" + link + " -> " + pluginDir);

                if (!File.Exists(Path.Combine(link, "package.json")) || !File.Exists(Path.Combine(link, "client.js")))
                    throw new InvalidOperationException("安装完成但未能验证插件文件。");
                sb.AppendLine();
                sb.AppendLine("一条过 · H3 导演台 安装成功。请完全退出并重新打开 DeepSeek Harness。");
                sb.AppendLine("打开左侧「一条过 · H3 导演台」→ 顶部「套件管家」→ 按提示安装缺失组件和模型。");
                sb.AppendLine("H3 视频权重在 h3-studio 的模型页面下载（不是套件管家里的那个 Krea 2 图片模型包）。");
                log = sb.ToString();
                try
                {
                    string logDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "KGeDirector");
                    Directory.CreateDirectory(logDir);
                    File.WriteAllText(Path.Combine(logDir, "install.log"), log, new UTF8Encoding(false));
                }
                catch { }
                return true;
            }
            catch (Exception ex)
            {
                sb.AppendLine();
                sb.AppendLine("安装失败：" + ex.Message);
                log = sb.ToString();
                return false;
            }
        }
    }

    internal sealed class InstallerForm : Form
    {
        private readonly Label status = new Label();
        private readonly TextBox logBox = new TextBox();
        private readonly Button installBtn = new Button();
        private readonly Button closeBtn = new Button();
        private readonly Label pathLabel = new Label();
        private string profileDir;

        public InstallerForm()
        {
            Text = "一条过 · H3 导演台 · 一键安装";
            StartPosition = FormStartPosition.CenterScreen;
            MinimumSize = new Size(760, 560);
            ClientSize = new Size(760, 560);
            BackColor = Color.FromArgb(8, 11, 15);
            ForeColor = Color.FromArgb(244, 241, 234);
            Font = new Font("Microsoft YaHei UI", 10F, FontStyle.Regular);
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;

            Label mark = new Label();
            mark.Text = "过";
            mark.Font = new Font("Microsoft YaHei UI", 22F, FontStyle.Bold);
            mark.ForeColor = Color.FromArgb(143, 211, 200);
            mark.BackColor = Color.FromArgb(19, 31, 35);
            mark.TextAlign = ContentAlignment.MiddleCenter;
            mark.SetBounds(36, 34, 58, 58);
            Controls.Add(mark);

            Label title = new Label();
            title.Text = "一条过 · H3 导演台  ·  一键安装";
            title.Font = new Font("Microsoft YaHei UI", 19F, FontStyle.Bold);
            title.ForeColor = Color.FromArgb(244, 241, 234);
            title.SetBounds(112, 34, 560, 40);
            Controls.Add(title);

            Label sub = new Label();
            sub.Text = "H3 Director · 本地 AI 短剧导演台 · 基于 Tela × MiniMax H3";
            sub.ForeColor = Color.FromArgb(160, 167, 166);
            sub.SetBounds(114, 75, 560, 26);
            Controls.Add(sub);

            Label desc = new Label();
            desc.Text = "安装器会完成：释放插件文件 → 登记到 DSH desktop 配置 → 建立本地插件链接。\r\n无需管理员权限，插件内置当前版本，不会下载模型或修改你的项目；从 K哥导演台旧版升级会自动迁移。";
            desc.ForeColor = Color.FromArgb(205, 203, 195);
            desc.SetBounds(38, 128, 680, 55);
            Controls.Add(desc);

            pathLabel.SetBounds(38, 192, 680, 50);
            pathLabel.ForeColor = Color.FromArgb(143, 211, 200);
            Controls.Add(pathLabel);

            status.Text = "准备就绪。请先确保已安装并至少启动过一次 DeepSeek Harness。";
            status.ForeColor = Color.FromArgb(205, 203, 195);
            status.SetBounds(38, 252, 680, 28);
            Controls.Add(status);

            logBox.Multiline = true;
            logBox.ReadOnly = true;
            logBox.ScrollBars = ScrollBars.Vertical;
            logBox.BackColor = Color.FromArgb(13, 19, 25);
            logBox.ForeColor = Color.FromArgb(194, 208, 205);
            logBox.Font = new Font("Consolas", 9.5F);
            logBox.BorderStyle = BorderStyle.FixedSingle;
            logBox.SetBounds(38, 286, 684, 190);
            Controls.Add(logBox);

            installBtn.Text = "一键安装";
            installBtn.Font = new Font("Microsoft YaHei UI", 11F, FontStyle.Bold);
            installBtn.BackColor = Color.FromArgb(143, 211, 200);
            installBtn.ForeColor = Color.FromArgb(6, 21, 18);
            installBtn.FlatStyle = FlatStyle.Flat;
            installBtn.FlatAppearance.BorderSize = 0;
            installBtn.SetBounds(544, 492, 178, 44);
            installBtn.Cursor = Cursors.Hand;
            installBtn.Click += InstallBtn_Click;
            Controls.Add(installBtn);

            closeBtn.Text = "退出";
            closeBtn.BackColor = Color.FromArgb(26, 34, 40);
            closeBtn.ForeColor = Color.FromArgb(230, 227, 219);
            closeBtn.FlatStyle = FlatStyle.Flat;
            closeBtn.FlatAppearance.BorderColor = Color.FromArgb(75, 86, 91);
            closeBtn.SetBounds(432, 492, 100, 44);
            closeBtn.Click += delegate { Close(); };
            Controls.Add(closeBtn);

            Load += delegate
            {
                profileDir = Program.FindProfile();
                pathLabel.Text = profileDir == null
                    ? "未找到 DSH 个人配置（%USERPROFILE%\\.dsh\\profiles\\desktop）。\r\n请先安装并启动一次 DeepSeek Harness，然后重新打开本安装包。"
                    : "DSH 配置：" + profileDir + "\r\n插件将安装到：" + Program.DefaultPluginDir();
                if (profileDir == null) installBtn.Enabled = false;
            };
        }

        private void InstallBtn_Click(object sender, EventArgs e)
        {
            installBtn.Enabled = false;
            closeBtn.Enabled = false;
            status.Text = "正在安装，请稍候…";
            Application.DoEvents();
            string log;
            bool ok = Program.InstallCore(profileDir, null, false, out log);
            logBox.Text = log;
            status.Text = ok ? "安装完成 — 请完全退出并重新打开 DeepSeek Harness。" : "安装未完成，请查看下方原因。";
            if (ok)
            {
                MessageBox.Show(this,
                    "一条过 · H3 导演台已安装完成。\r\n\r\n请完全退出并重新打开 DeepSeek Harness：\r\n左侧会出现「一条过 · H3 导演台」→ 顶部「套件管家」→ 按提示安装组件和模型。\r\n\r\n注意：H3 视频权重要在 h3-studio 的模型页面下载；Krea 2 图片模型包可在套件管家直接下载。",
                    "安装完成", MessageBoxButtons.OK, MessageBoxIcon.Information);
            }
            else
            {
                MessageBox.Show(this, "没有安装成功。请查看窗口中的原因；如提示配置无法识别，可把 install.log 发给作者。", "安装未完成", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            }
            closeBtn.Enabled = true;
            installBtn.Enabled = true;
        }
    }
}
