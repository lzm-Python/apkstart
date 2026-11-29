'use strict';
/**
 * 极简启动器的全部渲染逻辑：一个应用列表 + 一条底栏 + 一个运行时提示条。
 * 没有设置页、没有搜索框、没有多视图 —— 设置项一律用 store.js 的默认值。
 */
const api = window.apkstart;
const $ = (id) => document.getElementById(id);

const listEl = $('list');
const emptyEl = $('empty');
const bannerEl = $('banner');
const bannerText = $('bannerText');
const stateEl = $('state');
const dotEl = $('dot');
const progEl = $('prog');
const progBar = $('progBar');
const footText = $('footText');
const dropEl = $('drop');
const toastsEl = $('toasts');

let apps = [];
let installing = 0;

/* ---------------- 小工具 ---------------- */

function toast(message, type = '') {
  const el = document.createElement('div');
  el.className = 'toast' + (type ? ' ' + type : '');
  el.textContent = message;
  toastsEl.appendChild(el);
  setTimeout(() => el.remove(), 3600);
}

function showProgress(percent, message, indeterminate = false) {
  progEl.hidden = false;
  progEl.classList.toggle('indet', indeterminate || percent == null);
  progBar.style.width = (percent == null ? 40 : Math.max(0, Math.min(100, percent))) + '%';
  if (message) footText.textContent = message;
}

function hideProgress(message = '拖入 .apk 即可安装') {
  progEl.hidden = true;
  progEl.classList.remove('indet');
  progBar.style.width = '0';
  footText.textContent = message;
}

function setRuntime(ready, text, busy = false) {
  dotEl.className = 'dot' + (busy ? ' busy' : ready ? ' ok' : '');
  stateEl.textContent = text;
}

/* ---------------- 列表 ---------------- */

function renderApps() {
  listEl.textContent = '';
  emptyEl.hidden = apps.length > 0;

  for (const app of apps) {
    const row = document.createElement('div');
    row.className = 'row';
    row.dataset.pkg = app.package;

    if (app.iconUrl) {
      const img = document.createElement('img');
      img.className = 'icon';
      img.src = app.iconUrl;
      row.appendChild(img);
    } else {
      const ph = document.createElement('div');
      ph.className = 'icon';
      row.appendChild(ph);
    }

    const meta = document.createElement('div');
    meta.className = 'meta';
    const label = document.createElement('div');
    label.className = 'label';
    label.textContent = app.label || app.package;
    meta.appendChild(label);
    const sub = document.createElement('div');
    sub.className = 'sub';
    sub.textContent = app.versionName ? `${app.package} · ${app.versionName}` : app.package;
    meta.appendChild(sub);
    row.appendChild(meta);

    const acts = document.createElement('div');
    acts.className = 'acts';

    const mainBtn = document.createElement('button');
    mainBtn.className = 'btn' + (app.running ? '' : ' primary');
    mainBtn.textContent = app.running ? '停止' : '启动';
    mainBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (app.running) stopApp(app.package);
      else launchApp(app.package);
    });
    acts.appendChild(mainBtn);

    const delBtn = document.createElement('button');
    delBtn.className = 'btn del';
    delBtn.textContent = '卸载';
    delBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      uninstallApp(app);
    });
    acts.appendChild(delBtn);
    row.appendChild(acts);

    if (app.running) {
      const tag = document.createElement('span');
      tag.className = 'running';
      tag.textContent = '运行中';
      row.appendChild(tag);
    }

    row.addEventListener('click', () => launchApp(app.package));
    row.addEventListener('contextmenu', async (e) => {
      e.preventDefault();
      try {
        await api.createShortcut(app.package);
        toast('桌面快捷方式已创建', 'ok');
      } catch (err) {
        toast(err.message || '创建快捷方式失败', 'err');
      }
    });
    listEl.appendChild(row);
  }
}

async function refreshApps() {
  try {
    apps = await api.listApps();
  } catch (_) {
    apps = [];
  }
  renderApps();
}

let bundledFlag = null;

async function refreshRuntime() {
  try {
    const s = await api.runtimeStatus();
    if (bundledFlag === null) bundledFlag = !!s.bundled;
    const ready = !!(s.ready || s.deviceOnline);
    // 内置包里「组件齐、镜像已展开」= 随时能装 APK，只是模拟器还没起。
    // 这时状态灯该是绿的，banner 该收起来，别一直挂着「展开镜像」让人以为没做完。
    const extractDone = !!s.sysimgOk && !!s.emulatorOk && s.needsExtract === false;
    if (ready) setRuntime(true, '运行时已就绪');
    else if (s.installing) setRuntime(false, '正在准备运行时…', true);
    else if (s.vmRunning || s.vmStarting) setRuntime(false, '运行时启动中…', true);
    else if (bundledFlag && extractDone) setRuntime(true, '运行时已就绪');
    else if (bundledFlag) setRuntime(false, '运行时随包内置');
    else setRuntime(false, '运行时未就绪');

    // 随包内置时不存在「下载」这一步：镜像压缩在安装目录里，第一次启动应用时
    // 就地展开即可。只有真的缺组件（emulator 不在）才算需要准备。
    let needSetup;
    if (bundledFlag) {
      $('btnSetup').textContent = '展开镜像';
      const broken = !s.emulatorOk || !s.sysimgOk;
      if (broken) {
        needSetup = true;
        bannerText.textContent = '安装包里自带的运行时有问题，需要重新准备（会联网下载）';
      } else if (!ready && !s.vmRunning && !s.vmStarting && s.needsExtract !== false) {
        // 组件齐全、镜像还没展开：给出真实预期，别让人以为又要下载
        needSetup = true;
        bannerText.textContent = '运行时已在安装包里；首次启动应用时会先展开系统镜像（约 2–3 分钟，只做一次，不联网）';
      } else {
        needSetup = false;
      }
    } else {
      $('btnSetup').textContent = '初始化';
      needSetup = !s.installed || (!s.emulatorOk && !s.ready);
      if (needSetup) bannerText.textContent = '安卓运行时还没准备好，首次使用需要下载约 1.5 GB';
    }
    bannerEl.hidden = !needSetup;
    listEl.classList.toggle('with-banner', needSetup);
  } catch (_) {
    setRuntime(false, '状态未知');
  }
}

/* ---------------- 动作 ---------------- */

async function launchApp(pkg) {
  const row = listEl.querySelector(`[data-pkg="${CSS.escape(pkg)}"]`);
  if (row) row.classList.add('sel');
  try {
    const r = await api.launch(pkg);
    if (r && r.ok === false) toast(r.error || '启动失败', 'err');
    else api.winHide();
  } catch (err) {
    toast(err.message || '启动失败', 'err');
  } finally {
    if (row) row.classList.remove('sel');
    refreshApps();
  }
}

async function stopApp(pkg) {
  try {
    await api.stop(pkg);
    toast('已停止');
  } catch (err) {
    toast(err.message || '停止失败', 'err');
  }
  refreshApps();
}

async function uninstallApp(app) {
  const r = await api.confirm({
    title: '卸载应用',
    message: `卸载「${app.label || app.package}」？`,
    detail: '应用本身和它的数据都会被删除，桌面快捷方式一并清掉。',
    okLabel: '卸载',
  });
  if (r.response !== 1) return;
  try {
    await api.uninstall(app.package);
    toast('已卸载', 'ok');
  } catch (err) {
    toast(err.message || '卸载失败', 'err');
  }
  refreshApps();
}

async function installPaths(paths) {
  for (const p of paths) {
    installing += 1;
    try {
      await api.installApk(p);
    } catch (err) {
      toast(err.message || '安装失败', 'err');
    } finally {
      installing -= 1;
      hideProgress();
    }
  }
  refreshApps();
}

/* ---------------- 事件 ---------------- */

function bind() {
  $('btnInstall').addEventListener('click', async () => {
    const paths = await api.pickApk();
    if (paths && paths.length) installPaths(paths);
  });

  $('btnMin').addEventListener('click', () => api.winMinimize());
  $('btnMax').addEventListener('click', () => api.winMaximize());
  $('btnClose').addEventListener('click', () => api.winClose());

  $('btnSetup').addEventListener('click', async () => {
    const bundled = bundledFlag === null ? false : bundledFlag;
    if (bundled) {
      bannerText.textContent = '正在本机展开系统镜像，一次性操作，不需要联网…';
      setRuntime(false, '正在展开镜像…', true);
      showProgress(null, '正在展开系统镜像…', true);
      const r = await api.runtimeStart();
      if (r && r.ok === false) toast(r.error || '运行时启动失败', 'err');
      hideProgress();
      refreshRuntime();
      return;
    }
    bannerText.textContent = '正在准备运行时，这一步会下载约 1.5 GB，请保持联网…';
    setRuntime(false, '正在准备运行时…', true);
    showProgress(null, '正在准备运行时…', true);
    const r = await api.autoDeploy({ force: true });
    if (r && r.ok === false) toast(r.error || '运行时初始化失败', 'err');
    hideProgress();
    refreshRuntime();
  });

  // 拖 .apk 进窗口即安装
  let dragDepth = 0;
  window.addEventListener('dragenter', (e) => {
    e.preventDefault();
    dragDepth += 1;
    dropEl.hidden = false;
  });
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (!dragDepth) dropEl.hidden = true;
  });
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    dragDepth = 0;
    dropEl.hidden = true;
    const files = Array.from(e.dataTransfer.files || []);
    const paths = files.map((f) => api.pathForFile(f)).filter((p) => /\.(apk|apks|xapk)$/i.test(p || ''));
    if (!paths.length) {
      toast('只能安装 .apk / .apks / .xapk 文件', 'err');
      return;
    }
    installPaths(paths);
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      refreshApps();
      refreshRuntime();
    }
  });
}

function watch() {
  api.on('install:start', () => {
    bannerEl.hidden = true;
    listEl.classList.remove('with-banner');
    showProgress(null, '正在解析 APK…', true);
  });

  api.on('install:progress', (p = {}) => {
    if (p.stage === 'error') return;
    if (p.percent != null) showProgress(p.percent, p.message || '正在安装…');
    else showProgress(null, p.message || '正在安装…', true);
  });

  api.on('install:done', (r) => {
    hideProgress();
    toast(`${(r.app && r.app.label) || '应用'} 已安装`, 'ok');
    refreshApps();
    refreshRuntime();
  });

  api.on('install:error', (p = {}) => {
    hideProgress();
    toast(p.message || '安装失败', 'err');
  });

  api.on('toast', (p = {}) => {
    toast(p.message || '', p.type === 'error' || p.type === 'err' ? 'err' : p.type || '');
  });

  api.on('app:launched', () => refreshApps());

  api.on('provision:progress', (p = {}) => {
    if (p.message) showProgress(p.percent, p.message, p.percent == null);
    if (p.percent === 100) {
      hideProgress();
      refreshRuntime();
    }
  });

  api.on('ui:navigate', (target) => {
    // 极简版没有设置页；引导类跳转一律变成提示条
    if (target === 'setup' || target === 'settings') {
      bannerEl.hidden = false;
      listEl.classList.add('with-banner');
    }
  });
}

bind();
watch();
refreshApps();
refreshRuntime();
setInterval(() => {
  if (!document.hidden && !installing) refreshRuntime();
}, 8000);
