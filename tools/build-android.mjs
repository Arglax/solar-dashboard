// Builds the Android app with the Android SDK command line tools. No Gradle and no packages.
//   node tools/build-android.mjs --version 1.0.0 --code 1 --key D:/keys/solar-home.jks --pass-file D:/keys/solar-home.pass [--out dir]
//   Add --site http://localhost:8861/ for a separate test app that opens a local copy of the site.
import { execFileSync } from 'node:child_process'; import path from 'node:path'; import os from 'node:os'; import { fileURLToPath } from 'node:url';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, statSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; }, win = process.platform === 'win32';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), SDK = process.env.ANDROID_HOME ?? path.join(process.env.LOCALAPPDATA ?? os.homedir(), 'Android/Sdk'), JDK = process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, 'bin') : '';
const API = arg('api', '36'), BT = path.join(SDK, 'build-tools', arg('tools', '36.0.0')), JAR = path.join(SDK, 'platforms', `android-${API}`, 'android.jar'), site = arg('site'), out = path.resolve(arg('out', path.join(ROOT, 'dist'))), key = arg('key'), pass = arg('pass-file');
if (!key || !pass) throw new Error('Give --key and --pass-file.');
const run = (c, a) => execFileSync(c, a, { stdio: ['ignore', 'inherit', 'inherit'] }), java = (jar, main, a) => run(path.join(JDK, 'java'), ['-cp', path.join(BT, 'lib', jar), main, ...a]), exe = n => path.join(BT, n + (win ? '.exe' : ''));
mkdirSync(out, { recursive: true }); const W = mkdtempSync(path.join(out, 'build-')), w = (...p) => path.join(W, ...p);
try {
  cpSync(path.join(ROOT, 'android'), w('a'), { recursive: true }); mkdirSync(w('gen')); mkdirSync(w('cls')); mkdirSync(w('dex'));
  if (site) { const f = w('a/res/values/strings.xml'); writeFileSync(f, readFileSync(f, 'utf8').replace(/(name="site"[^>]*>)[^<]*/, `$1${site}`).replace('>Solar home<', '>Solar home test<')); const m = w('a/AndroidManifest.xml'); writeFileSync(m, readFileSync(m, 'utf8').replace('usesCleartextTraffic="false"', 'usesCleartextTraffic="true" android:debuggable="true"')); }
  run(exe('aapt2'), ['compile', '--dir', w('a/res'), '-o', w('res.zip')]);
  run(exe('aapt2'), ['link', '-o', w('u.apk'), '-I', JAR, '--manifest', w('a/AndroidManifest.xml'), '--java', w('gen'), '--min-sdk-version', '26', '--target-sdk-version', API, '--version-code', arg('code', '1'), '--version-name', arg('version', '1.0.0'), ...(site ? ['--rename-manifest-package', 'com.arglax.solarhome.test'] : []), w('res.zip')]);
  run(path.join(JDK, 'javac'), ['-nowarn', '-Xlint:-options', '-source', '11', '-target', '11', '-encoding', 'UTF-8', '-classpath', JAR, '-d', w('cls'), w('gen/com/arglax/solarhome/R.java'), w('a/src/MainActivity.java')]);
  java('d8.jar', 'com.android.tools.r8.D8', ['--release', '--min-api', '26', '--lib', JAR, '--output', w('dex'), ...readdirSync(w('cls/com/arglax/solarhome')).map(f => w('cls/com/arglax/solarhome', f))]);
  run(path.join(JDK, 'jar'), ['--update', '--no-manifest', '--file', w('u.apk'), '-C', w('dex'), 'classes.dex']);
  run(exe('zipalign'), ['-f', '-p', '4', w('u.apk'), w('z.apk')]);
  const apk = path.join(out, `SolarHome-${site ? 'test' : 'v' + arg('version', '1.0.0')}.apk`);
  java('apksigner.jar', 'com.android.apksigner.ApkSignerTool', ['sign', '--ks', path.resolve(key), '--ks-pass', `file:${path.resolve(pass)}`, '--v4-signing-enabled', 'false', '--out', apk, w('z.apk')]);
  java('apksigner.jar', 'com.android.apksigner.ApkSignerTool', ['verify', '--min-sdk-version', '26', apk]); console.log(`${apk} (${Math.round(statSync(apk).size / 1024)} KB)`);
} finally { rmSync(W, { recursive: true, force: true }); }
