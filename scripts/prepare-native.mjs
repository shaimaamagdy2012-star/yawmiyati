import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const rootDir = process.cwd();
const wwwDir = path.join(rootDir, 'www');
const args = process.argv.slice(2);
const webOnly = args.includes('--web-only');
const platformArg = (args.find((a) => a.startsWith('--platform=')) || '--platform=all').split('=')[1];

function copyRecursive(src, dest) {
  if (!fs.existsSync(src)) return;
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      copyRecursive(path.join(src, entry), path.join(dest, entry));
    }
  } else {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
}

function buildWebDir() {
  if (fs.existsSync(wwwDir)) {
    fs.rmSync(wwwDir, { recursive: true, force: true });
  }
  fs.mkdirSync(wwwDir, { recursive: true });

  for (const file of ['index.html', 'manifest.webmanifest', 'sw.js']) {
    if (fs.existsSync(path.join(rootDir, file))) {
      fs.copyFileSync(path.join(rootDir, file), path.join(wwwDir, file));
    }
  }
  for (const folder of ['css', 'js', 'assets']) {
    copyRecursive(path.join(rootDir, folder), path.join(wwwDir, folder));
  }
  console.log('✓ Built clean www/ web directory');
}

function run(cmd) {
  console.log(`> ${cmd}`);
  execSync(cmd, { stdio: 'inherit', cwd: rootDir });
}

function patchAndroid() {
  const androidResDir = path.join(rootDir, 'android', 'app', 'src', 'main', 'res');
  const rawDir = path.join(androidResDir, 'raw');
  const drawableDir = path.join(androidResDir, 'drawable');
  const soundsDir = path.join(rootDir, 'assets', 'sounds');

  fs.mkdirSync(rawDir, { recursive: true });
  fs.mkdirSync(drawableDir, { recursive: true });

  if (fs.existsSync(soundsDir)) {
    for (const f of fs.readdirSync(soundsDir)) {
      if (f.endsWith('.wav')) {
        fs.copyFileSync(path.join(soundsDir, f), path.join(rawDir, f));
      }
    }
    console.log('✓ Copied WAV notification tones to android/app/src/main/res/raw/');
  }

  // Notification small icon & mipmap launcher icon
  const icon192 = path.join(rootDir, 'assets', 'icon-192.png');
  const icon512 = path.join(rootDir, 'assets', 'icon-512.png');
  if (fs.existsSync(icon192)) {
    fs.copyFileSync(icon192, path.join(drawableDir, 'ic_stat_yawmiyati.png'));
  }
  for (const density of ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi']) {
    const mipDir = path.join(androidResDir, `mipmap-${density}`);
    if (fs.existsSync(mipDir) && fs.existsSync(icon512)) {
      fs.copyFileSync(icon512, path.join(mipDir, 'ic_launcher.png'));
      fs.copyFileSync(icon512, path.join(mipDir, 'ic_launcher_round.png'));
    }
  }

  // Patch AndroidManifest.xml permissions for notifications & reboot persistence
  const manifestPath = path.join(rootDir, 'android', 'app', 'src', 'main', 'AndroidManifest.xml');
  if (fs.existsSync(manifestPath)) {
    let xml = fs.readFileSync(manifestPath, 'utf8');
    const perms = [
      'android.permission.POST_NOTIFICATIONS',
      'android.permission.SCHEDULE_EXACT_ALARM',
      'android.permission.RECEIVE_BOOT_COMPLETED',
      'android.permission.WAKE_LOCK'
    ];
    for (const perm of perms) {
      if (!xml.includes(perm)) {
        xml = xml.replace(
          '<application',
          `    <uses-permission android:name="${perm}" />\n\n    <application`
        );
      }
    }
    fs.writeFileSync(manifestPath, xml, 'utf8');
    console.log('✓ Patched AndroidManifest.xml notification & boot permissions');
  }

  // Patch strings.xml display name
  const stringsPath = path.join(androidResDir, 'values', 'strings.xml');
  if (fs.existsSync(stringsPath)) {
    let sxml = fs.readFileSync(stringsPath, 'utf8');
    sxml = sxml.replace(/<string name="app_name">.*?<\/string>/, '<string name="app_name">يوميّاتي</string>');
    fs.writeFileSync(stringsPath, sxml, 'utf8');
  }
}

function patchIOS() {
  const iosAppDir = path.join(rootDir, 'ios', 'App', 'App');
  const soundsDir = path.join(rootDir, 'assets', 'sounds');
  if (!fs.existsSync(iosAppDir)) return;

  if (fs.existsSync(soundsDir)) {
    for (const f of fs.readdirSync(soundsDir)) {
      if (f.endsWith('.wav')) {
        fs.copyFileSync(path.join(soundsDir, f), path.join(iosAppDir, f));
      }
    }
    console.log('✓ Copied WAV notification tones to ios/App/App/');
  }

  // Copy app icon into iOS AppIcon asset set
  const icon512 = path.join(rootDir, 'assets', 'icon-512.png');
  const appIconDir = path.join(iosAppDir, 'Assets.xcassets', 'AppIcon.appiconset');
  if (fs.existsSync(icon512) && fs.existsSync(appIconDir)) {
    for (const f of fs.readdirSync(appIconDir)) {
      if (f.endsWith('.png')) {
        fs.copyFileSync(icon512, path.join(appIconDir, f));
      }
    }
  }

  // Patch Info.plist
  const plistPath = path.join(iosAppDir, 'Info.plist');
  if (fs.existsSync(plistPath)) {
    let plist = fs.readFileSync(plistPath, 'utf8');
    if (!plist.includes('NSUserNotificationsUsageDescription')) {
      plist = plist.replace(
        '</dict>\n</plist>',
        `  <key>NSUserNotificationsUsageDescription</key>\n  <string>نحتاج إذن الإشعارات لتذكيرك بمهامك اليومية وأورادك في مواعيدها.</string>\n</dict>\n</plist>`
      );
    }
    plist = plist.replace(
      /(<key>CFBundleDisplayName<\/key>\s*<string>).*?(<\/string>)/s,
      '$1يوميّاتي$2'
    );
    fs.writeFileSync(plistPath, plist, 'utf8');
    console.log('✓ Patched iOS Info.plist');
  }
}

buildWebDir();

if (!webOnly) {
  if (platformArg === 'android' || platformArg === 'all') {
    if (!fs.existsSync(path.join(rootDir, 'android'))) {
      run('npx cap add android');
    }
    run('npx cap sync android');
    patchAndroid();
  }
  if (platformArg === 'ios' || platformArg === 'all') {
    if (!fs.existsSync(path.join(rootDir, 'ios'))) {
      run('npx cap add ios');
    }
    run('npx cap sync ios');
    patchIOS();
  }
}
