// Theme, ShadowLayer and CompletionDialog are the same as in the LAPSE!T v2 installer, so both look alike.
// C# 5 only: built with the .NET Framework csc.exe (build.ps1).
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Windows.Forms;
using Microsoft.Win32;

namespace DropItInstaller
{
    internal static class Theme
    {
        // Same values as the panels' css/native.css (Photoshop's default grey)
        public static readonly Color Bg = ColorTranslator.FromHtml("#535353");
        public static readonly Color Ink = ColorTranslator.FromHtml("#f0f0f0");
        public static readonly Color Muted = ColorTranslator.FromHtml("#c9c9c9");
        public static readonly Color Watermark = ColorTranslator.FromHtml("#444444"); // fields
        public static readonly Color Accent = ColorTranslator.FromHtml("#1473e6");
        public static readonly Color AccentHover = ColorTranslator.FromHtml("#0d66d0");
        public static readonly Color Edge = ColorTranslator.FromHtml("#8f8f8f");
        public static readonly Color Error = ColorTranslator.FromHtml("#ff9a9e"); // readable on the grey

        // 11px body, 13px title, weights 400 and 600
        public static Font Ui(float size, FontStyle style = FontStyle.Regular)
        {
            bool title = size >= 10f;
            return new Font(title || style == FontStyle.Bold ? "Segoe UI Semibold" : "Segoe UI", title ? 9.75f : 8.25f);
        }

        // 24px pill, filled or outlined
        public static void Pill(Button b, bool primary)
        {
            b.FlatStyle = FlatStyle.Flat;
            b.FlatAppearance.BorderSize = 0;
            b.Paint += (s, e) =>
            {
                var g = e.Graphics;
                g.Clear(b.Parent.BackColor);
                g.SmoothingMode = System.Drawing.Drawing2D.SmoothingMode.AntiAlias;
                var r = new RectangleF(1, 1, b.Width - 3, b.Height - 3);
                bool over = b.Enabled && b.ClientRectangle.Contains(b.PointToClient(Cursor.Position));
                using (var path = new System.Drawing.Drawing2D.GraphicsPath())
                {
                    path.AddArc(r.X, r.Y, r.Height, r.Height, 90, 180);
                    path.AddArc(r.Right - r.Height, r.Y, r.Height, r.Height, 270, 180);
                    path.CloseFigure();
                    Color fill = primary && b.Enabled ? (over ? AccentHover : Accent) : Color.FromArgb(over ? 26 : 0, Color.White);
                    using (var brush = new SolidBrush(fill)) g.FillPath(brush, path);
                    Color line = b.Focused ? Ink : primary && b.Enabled ? fill : Edge;
                    using (var pen = new Pen(line)) g.DrawPath(pen, path);
                }
                TextRenderer.DrawText(g, b.Text, b.Font, b.ClientRectangle, b.Enabled ? Color.White : Edge,
                    TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter);
            };
        }
    }

    internal class ShadowLayer : Form
    {
        public ShadowLayer()
        {
            FormBorderStyle = FormBorderStyle.None;
            ShowInTaskbar = false;
            StartPosition = FormStartPosition.Manual;
            BackColor = Color.Black;
        }

        protected override bool ShowWithoutActivation { get { return true; } }

        protected override CreateParams CreateParams
        {
            get
            {
                var p = base.CreateParams;
                p.ExStyle |= 0x20 | 0x80 | 0x08000000; // click-through, not in Alt-Tab, never focused
                return p;
            }
        }
    }

    public class CompletionDialog : Form
    {
        // Own soft shadow: the system one is missing when "shadows under windows" is switched off
        private readonly System.Collections.Generic.List<Form> shadows = new System.Collections.Generic.List<Form>();

        protected override void OnShown(EventArgs e)
        {
            base.OnShown(e);
            for (int i = 12; i >= 1; i--)
            {
                var layer = new ShadowLayer { Bounds = new Rectangle(Left - i, Top - i + 6, Width + 2 * i, Height + 2 * i), Opacity = 0.035, TopMost = TopMost };
                if (Owner != null) layer.Show(Owner); else layer.Show();
                shadows.Add(layer);
            }
            BringToFront();
            Activate();
        }

        protected override void OnFormClosed(FormClosedEventArgs e)
        {
            foreach (var layer in shadows) layer.Dispose();
            base.OnFormClosed(e);
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            base.OnPaint(e);
            using (var pen = new Pen(Theme.Watermark, 2))
                e.Graphics.DrawRectangle(pen, 1, 1, ClientSize.Width - 2, ClientSize.Height - 2);
        }

        public CompletionDialog(string titleText, string bodyText, bool isError)
        {
            Text = titleText;
            ClientSize = new Size(430, 235);
            FormBorderStyle = FormBorderStyle.None;
            MaximizeBox = false;
            MinimizeBox = false;
            ControlBox = false;
            StartPosition = FormStartPosition.CenterParent;
            BackColor = Theme.Bg;
            ForeColor = Theme.Ink;
            Font = Theme.Ui(9f);

            var heading = new Label
            {
                Text = isError ? "⚠ " + titleText : titleText,
                Location = new Point(20, 20),
                Size = new Size(390, 24),
                Font = Theme.Ui(11.5f, FontStyle.Bold),
                ForeColor = isError ? Theme.Error : Theme.Ink
            };

            var body = new Label
            {
                Text = bodyText,
                Location = new Point(20, 62),
                Size = new Size(390, 112),
                Font = Theme.Ui(8.3f),
                ForeColor = Theme.Muted
            };

            var exitBtn = new Button
            {
                Text = isError ? "Close" : "Exit",
                Location = new Point(290, 192),
                Size = new Size(120, 26),
                Font = Theme.Ui(9f, FontStyle.Bold),
                Cursor = Cursors.Hand,
                DialogResult = DialogResult.OK
            };
            Theme.Pill(exitBtn, true);

            AcceptButton = exitBtn;
            Controls.Add(heading);
            Controls.Add(body);
            Controls.Add(exitBtn);
        }

    }

    public class InstallerForm : Form
    {
        private const string Panel_ = "com.dropit.cep";
        private const string AiPanel = "com.dropit.ai";
        private const string OldPanel = "com.driveshop.cep"; // the panel before its rename

        private readonly string extRoot = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "Adobe", "CEP", "extensions");

        private CheckBox psCheck;
        private CheckBox aiCheck;
        private CheckBox debugModeCheck;
        private Label statusLabel;

        public InstallerForm()
        {
            Text = "DROP!T Setup";
            ClientSize = new Size(500, 270);
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            StartPosition = FormStartPosition.CenterScreen;
            BackColor = Theme.Bg;
            ForeColor = Theme.Ink;
            Font = Theme.Ui(9f);
            try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }

            var title = Line("DROP!T", 18, 16, Theme.Ink);
            title.Font = Theme.Ui(10f);
            psCheck = Check("Adobe Photoshop", 96);
            aiCheck = Check("Adobe Illustrator", 120);
            debugModeCheck = Check("Allow unsigned panels (required)", 154);
            statusLabel = new Label { Text = "Ready to install.", Location = new Point(18, 190), Size = new Size(464, 18), ForeColor = Theme.Muted, Font = Theme.Ui(8.25f) };

            var uninstall = PillButton("Uninstall", 18, 226, 110, false);
            uninstall.Click += (s, e) => RunUninstall();
            var install = PillButton("Install", 352, 226, 130, true);
            install.Click += (s, e) => RunInstall();
            AcceptButton = install;

            Controls.AddRange(new Control[] {
                title,
                Line("Google Drive and local pictures inside Photoshop and Illustrator, by Dheeman", 18, 38, Theme.Muted),
                Line("Install for (close these applications first)", 18, 72, Theme.Ink),
                psCheck, aiCheck, debugModeCheck, statusLabel, install, uninstall });
        }

        private static Label Line(string text, int x, int y, Color color)
        {
            return new Label { Text = text, Location = new Point(x, y), AutoSize = true, ForeColor = color, Font = Theme.Ui(8.25f) };
        }

        private static CheckBox Check(string text, int y)
        {
            return new CheckBox { Text = text, Location = new Point(20, y), AutoSize = true, Checked = true, ForeColor = Theme.Ink, Font = Theme.Ui(8.25f) };
        }

        private static Button PillButton(string text, int x, int y, int width, bool primary)
        {
            var b = new Button { Text = text, Location = new Point(x, y), Size = new Size(width, 26), Font = Theme.Ui(8.25f, FontStyle.Bold), Cursor = Cursors.Hand };
            Theme.Pill(b, primary);
            return b;
        }

        private static void DeleteDir(string path)
        {
            if (Directory.Exists(path)) Directory.Delete(path, true);
        }

        // Unpacks beside the target first, so a failed unpack leaves the installed panel as it was.
        // A manifest replaces the Photoshop one, which makes the Illustrator copy of the same panel.
        private static void Unpack(string root, string name, Stream payload, Stream manifest)
        {
            string dest = Path.Combine(root, name);
            string stage = dest + ".new";
            Directory.CreateDirectory(root);
            DeleteDir(stage);
            payload.Position = 0;
            using (var zip = new ZipArchive(payload, ZipArchiveMode.Read, true)) zip.ExtractToDirectory(stage);
            if (manifest != null)
                using (var file = File.Create(Path.Combine(stage, "CSXS", "manifest.xml"))) manifest.CopyTo(file);
            DeleteDir(dest);
            Directory.Move(stage, dest);
        }

        private static void Install(string root, Stream payload, Stream aiManifest, bool ps, bool ai)
        {
            if (ps)
            {
                Unpack(root, Panel_, payload, null);
                DeleteDir(Path.Combine(root, OldPanel));
            }
            if (ai) Unpack(root, AiPanel, payload, aiManifest);
        }

        private static void Uninstall(string root, bool ps, bool ai)
        {
            if (ps)
            {
                DeleteDir(Path.Combine(root, Panel_));
                DeleteDir(Path.Combine(root, OldPanel));
            }
            if (ai) DeleteDir(Path.Combine(root, AiPanel));
        }

        private void Tell(string title, string body, bool isError)
        {
            using (var dialog = new CompletionDialog(title, body, isError)) dialog.ShowDialog(this);
        }

        // True when the user cannot go on: nothing is selected, or a selected application is open.
        private bool Blocked()
        {
            if (!psCheck.Checked && !aiCheck.Checked)
            {
                Tell("Nothing Selected", "Select Photoshop, Illustrator or both.", true);
                return true;
            }
            foreach (var app in new[] { psCheck.Checked ? "Photoshop" : null, aiCheck.Checked ? "Illustrator" : null })
            {
                if (app == null || Process.GetProcessesByName(app).Length == 0) continue;
                Tell("Close " + app, app + " is open. Close it, then try again.", true);
                return true;
            }
            return false;
        }

        private string Chosen()
        {
            return psCheck.Checked && aiCheck.Checked ? "Photoshop and Illustrator" : psCheck.Checked ? "Photoshop" : "Illustrator";
        }

        private void RunInstall()
        {
            if (Blocked()) return;
            try
            {
                if (debugModeCheck.Checked)
                {
                    for (int v = 11; v <= 13; v++)
                        using (RegistryKey key = Registry.CurrentUser.CreateSubKey(@"Software\Adobe\CSXS." + v))
                            key.SetValue("PlayerDebugMode", "1", RegistryValueKind.String);
                }
                var self = Assembly.GetExecutingAssembly();
                using (Stream payload = self.GetManifestResourceStream("payload.zip"))
                using (Stream aiManifest = self.GetManifestResourceStream("illustrator.xml"))
                    Install(extRoot, payload, aiManifest, psCheck.Checked, aiCheck.Checked);
                statusLabel.Text = "Installation complete.";
                Tell("Install Complete", "DROP!T is installed for " + Chosen() + ".\n\nNext steps:\n\u2022 Start " + Chosen() + "\n\u2022 Open Window > Extensions (legacy) > DROP!T", false);
                Application.Exit();
            }
            catch (Exception ex)
            {
                statusLabel.Text = "Installation failed.";
                Tell("Install Failed", ex.Message, true);
            }
        }

        private void RunUninstall()
        {
            if (Blocked()) return;
            var confirm = MessageBox.Show("Remove DROP!T from " + Chosen() + "?\n(Your folder list in %APPDATA%\\DROPIT will NOT be deleted.)",
                "Uninstall DROP!T", MessageBoxButtons.YesNo, MessageBoxIcon.Warning);
            if (confirm != DialogResult.Yes) return;
            try
            {
                Uninstall(extRoot, psCheck.Checked, aiCheck.Checked);
                statusLabel.Text = "Uninstall complete.";
                Tell("Uninstall Complete", "DROP!T has been removed from " + Chosen() + ".\nYour folder list remains in AppData.", false);
                Application.Exit();
            }
            catch (Exception ex)
            {
                statusLabel.Text = "Uninstall failed.";
                Tell("Uninstall Failed", ex.Message, true);
            }
        }

        [STAThread]
        public static void Main()
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new InstallerForm());
        }
    }
}
