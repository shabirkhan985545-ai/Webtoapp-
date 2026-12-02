(() => {
  const Templates = window.WebToAppTemplates;
  const Storage = window.WebToAppStorage;
  const Packager = window.WebToAppPackager;
  const AndroidBridge = window.WebToAppAndroid || null;

  let projects = [];
  let activeProject = null;
  let activeLang = 'html';
  let activeView = 'editor';
  let previewOrient = 'portrait';
  let consoleLogs = [];
  let consoleFilter = 'all';
  let saveTimer = null;
  let deferredInstallPrompt = null;
  let lastBuild = null;
  let activeCodeExportTab = 'kotlin';

  const el = (id) => document.getElementById(id);

  function showToast(msg) {
    const container = el('toast-container');
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = msg;
    container.appendChild(toast);
    setTimeout(() => {
      toast.remove();
    }, 2600);
  }

  function makeId() {
    return 'proj_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
  }

  function createProjectFromTemplate(templateId, customName) {
    const tpl = Templates[templateId] || Templates.counter;
    const appName = (customName || tpl.name).slice(0, 30);
    const slug = appName.toLowerCase().replace(/[^a-z0-9]/g, '') || 'webapp';
    const pkg = tpl.id === 'blank' ? `com.example.${slug}` : tpl.packageId;

    const proj = {
      id: makeId(),
      name: appName,
      templateId: tpl.id,
      updatedAt: Date.now(),
      html: tpl.html,
      css: tpl.css,
      js: tpl.js,
      config: {
        appName,
        packageId: pkg,
        version: '1.0.0',
        orientation: 'portrait',
        themeColor: tpl.themeColor || '#06B6D4',
        icon192DataUrl: '',
        icon512DataUrl: '',
        permissions: {
          camera: false,
          microphone: false,
          storage: true,
          bluetooth: false
        }
      }
    };
    const icons = renderMonogramIcons(proj.config.appName, proj.config.themeColor);
    proj.config.icon192DataUrl = icons.url192;
    proj.config.icon512DataUrl = icons.url512;
    return proj;
  }

  function drawIconCanvas(canvas, size, drawFn) {
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, size, size);
    drawFn(ctx, size);
    return canvas.toDataURL('image/png');
  }

  function renderMonogramIcons(appName, accentColor) {
    const initials = (appName || 'WA')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0] || '')
      .join('')
      .toUpperCase() || 'WA';
    const color = /^#[0-9a-fA-F]{6}$/.test(accentColor || '') ? accentColor : '#06B6D4';

    const paint = (ctx, size) => {
      const grad = ctx.createLinearGradient(0, 0, size, size);
      grad.addColorStop(0, '#0F172A');
      grad.addColorStop(1, '#0B0F14');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);

      ctx.strokeStyle = color;
      ctx.lineWidth = size * 0.05;
      const pad = size * 0.1;
      const r = size * 0.2;
      ctx.beginPath();
      ctx.moveTo(pad + r, pad);
      ctx.lineTo(size - pad - r, pad);
      ctx.quadraticCurveTo(size - pad, pad, size - pad, pad + r);
      ctx.lineTo(size - pad, size - pad - r);
      ctx.quadraticCurveTo(size - pad, size - pad, size - pad - r, size - pad);
      ctx.lineTo(pad + r, size - pad);
      ctx.quadraticCurveTo(pad, size - pad, pad, size - pad - r);
      ctx.lineTo(pad, pad + r);
      ctx.quadraticCurveTo(pad, pad, pad + r, pad);
      ctx.closePath();
      ctx.stroke();

      ctx.fillStyle = color;
      ctx.font = `800 ${Math.round(size * 0.36)}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(initials, size / 2, size / 2 + size * 0.03);
    };

    const c192 = el('canvas-192');
    const c512 = el('canvas-512');
    const url192 = drawIconCanvas(c192, 192, paint);
    const url512 = drawIconCanvas(c512, 512, paint);
    return { url192, url512 };
  }

  function renderUploadedIconToCanvases(img) {
    const paintImage = (ctx, size) => {
      ctx.fillStyle = '#0B0F14';
      ctx.fillRect(0, 0, size, size);
      const scale = Math.max(size / img.width, size / img.height);
      const w = img.width * scale;
      const h = img.height * scale;
      ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
    };
    const url192 = drawIconCanvas(el('canvas-192'), 192, paintImage);
    const url512 = drawIconCanvas(el('canvas-512'), 512, paintImage);
    activeProject.config.icon192DataUrl = url192;
    activeProject.config.icon512DataUrl = url512;
    el('icon-preview-img').src = url512;
    scheduleSave();
    updateBuildSummary();
    showToast('Icon resized to 192×192 and 512×512 PNG');
  }

  function syncIconCanvasesFromProject() {
    if (!activeProject.config.icon192DataUrl || !activeProject.config.icon512DataUrl) {
      const icons = renderMonogramIcons(activeProject.config.appName, activeProject.config.themeColor);
      activeProject.config.icon192DataUrl = icons.url192;
      activeProject.config.icon512DataUrl = icons.url512;
    } else {
      const img192 = new Image();
      img192.onload = () => drawIconCanvas(el('canvas-192'), 192, (ctx, s) => ctx.drawImage(img192, 0, 0, s, s));
      img192.src = activeProject.config.icon192DataUrl;

      const img512 = new Image();
      img512.onload = () => drawIconCanvas(el('canvas-512'), 512, (ctx, s) => ctx.drawImage(img512, 0, 0, s, s));
      img512.src = activeProject.config.icon512DataUrl;
    }
    el('icon-preview-img').src = activeProject.config.icon512DataUrl || activeProject.config.icon192DataUrl;
  }

  function scheduleSave() {
    el('editor-save-indicator').textContent = 'Saving...';
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      await Storage.saveProject(activeProject);
      Storage.setActiveProjectId(activeProject.id);
      const idx = projects.findIndex((p) => p.id === activeProject.id);
      if (idx >= 0) projects[idx] = activeProject;
      else projects.unshift(activeProject);
      el('editor-save-indicator').textContent = 'Saved offline';
    }, 260);
  }

  function updateLineNumbers() {
    const textarea = el('code-editor-textarea');
    const lines = textarea.value.split('\n').length;
    let nums = '';
    for (let i = 1; i <= lines; i++) {
      nums += i + (i < lines ? '\n' : '');
    }
    el('line-numbers').textContent = nums;
    el('editor-char-count').textContent = `${lines} lines • ${textarea.value.length} chars`;
  }

  function loadProjectIntoUi(proj) {
    activeProject = proj;
    Storage.setActiveProjectId(proj.id);

    el('header-project-name').textContent = proj.config.appName || proj.name;
    el('code-editor-textarea').value = proj[activeLang] || '';
    updateLineNumbers();

    el('cfg-app-name').value = proj.config.appName || '';
    el('cfg-package-id').value = proj.config.packageId || '';
    el('cfg-version').value = proj.config.version || '1.0.0';
    el('cfg-theme-color').value = proj.config.themeColor || '#06B6D4';
    el('cfg-theme-hex').value = (proj.config.themeColor || '#06B6D4').toUpperCase();

    const isLandscape = proj.config.orientation === 'landscape';
    el('orient-portrait').classList.toggle('active', !isLandscape);
    el('orient-landscape').classList.toggle('active', isLandscape);
    previewOrient = proj.config.orientation || 'portrait';

    const perms = proj.config.permissions || {};
    el('perm-camera').checked = !!perms.camera;
    el('perm-microphone').checked = !!perms.microphone;
    el('perm-storage').checked = perms.storage !== false;
    el('perm-bluetooth').checked = !!perms.bluetooth;

    validateConfigFields();
    syncIconCanvasesFromProject();
    updateBuildSummary();
    if (activeView === 'preview') {
      refreshPreview();
    }
  }

  function validateConfigFields() {
    const pkgValid = Packager.validatePackageId(activeProject.config.packageId);
    const badge = el('pkg-validation-badge');
    const pkgMsg = el('pkg-validation-msg');
    badge.textContent = pkgValid ? 'Valid' : 'Invalid';
    badge.className = 'status-badge ' + (pkgValid ? 'valid' : 'invalid');
    pkgMsg.textContent = pkgValid
      ? 'Valid reverse-domain Android package ID.'
      : 'Use lowercase segments separated by dots (e.g. com.example.app).';
    pkgMsg.className = 'field-hint' + (pkgValid ? '' : ' error');

    const verValid = Packager.validateVersion(activeProject.config.version);
    const verMsg = el('version-validation-msg');
    verMsg.textContent = verValid ? 'Semantic version (e.g. 1.0.0)' : 'Use format like 1.0.0';
    verMsg.className = 'field-hint' + (verValid ? '' : ' error');
    return pkgValid && verValid;
  }

  function switchView(viewName) {
    activeView = viewName;
    document.querySelectorAll('.view-pane').forEach((v) => v.classList.remove('active'));
    el('view-' + viewName).classList.add('active');

    document.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.nav === viewName);
    });

    if (viewName === 'preview') {
      refreshPreview();
    } else if (viewName === 'build') {
      updateBuildSummary();
    }
  }

  function refreshPreview() {
    const frame = el('phone-frame');
    frame.classList.remove('portrait', 'landscape');
    frame.classList.add(previewOrient);
    el('preview-orient-label').textContent = previewOrient === 'landscape' ? 'Landscape' : 'Portrait';
    el('preview-resolution-pill').textContent = previewOrient === 'landscape' ? '680 × 360' : '360 × 680';

    const sb = el('phone-status-bar');
    sb.style.background = activeProject.config.themeColor || '#06B6D4';
    el('phone-sb-app').textContent = activeProject.config.appName || 'App';
    const now = new Date();
    el('phone-sb-time').textContent = now.toTimeString().slice(0, 5);

    consoleLogs = [];
    renderConsole();
    el('preview-iframe').srcdoc = Packager.compilePreviewHtml(activeProject);
  }

  function appendConsoleLog(level, message) {
    const time = new Date().toTimeString().slice(0, 8);
    consoleLogs.push({ level, time, message });
    if (consoleLogs.length > 150) consoleLogs.shift();
    renderConsole();
  }

  function renderConsole() {
    const out = el('console-output');
    out.innerHTML = '';
    const errCount = consoleLogs.filter((l) => l.level === 'error').length;
    const badge = el('console-error-badge');
    badge.textContent = String(errCount);
    badge.classList.toggle('hidden', errCount === 0);

    const filtered = consoleFilter === 'all'
      ? consoleLogs
      : consoleLogs.filter((l) => (consoleFilter === 'log' ? (l.level === 'log' || l.level === 'info') : l.level === consoleFilter));

    if (!filtered.length) {
      const empty = document.createElement('div');
      empty.className = 'log-line log';
      empty.textContent = 'Console ready. Logs and runtime errors from your app appear here.';
      out.appendChild(empty);
      return;
    }

    for (const entry of filtered) {
      const row = document.createElement('div');
      row.className = 'log-line ' + entry.level;
      const t = document.createElement('span');
      t.className = 'log-time';
      t.textContent = entry.time;
      const m = document.createElement('span');
      m.textContent = `[${entry.level.toUpperCase()}] ${entry.message}`;
      row.append(t, m);
      out.appendChild(row);
    }
    out.scrollTop = out.scrollHeight;
  }

  function updateBuildSummary() {
    const cfg = activeProject.config;
    el('build-summary-icon').src = cfg.icon192DataUrl || '';
    el('build-summary-name').textContent = cfg.appName || 'Untitled App';
    el('build-summary-pkg').textContent = `${cfg.packageId || 'com.example.app'} • v${cfg.version || '1.0.0'}`;

    const chips = el('build-summary-chips');
    chips.innerHTML = '';
    const permNames = [];
    if (cfg.permissions.camera) permNames.push('Camera');
    if (cfg.permissions.microphone) permNames.push('Microphone');
    if (cfg.permissions.storage) permNames.push('SAF Storage');
    if (cfg.permissions.bluetooth) permNames.push('Bluetooth');

    [
      cfg.orientation === 'landscape' ? 'Landscape' : 'Portrait',
      cfg.themeColor,
      permNames.length ? permNames.join(' + ') : 'Zero Permissions',
      'No GPS'
    ].forEach((text) => {
      const span = document.createElement('span');
      span.className = 'mini-chip';
      span.textContent = text;
      chips.appendChild(span);
    });

    const pkgOk = Packager.validatePackageId(cfg.packageId);
    const nameOk = (cfg.appName || '').trim().length > 0;
    const iconOk = Boolean(cfg.icon192DataUrl && cfg.icon512DataUrl);
    const codeOk = (activeProject.html || '').trim().length > 0;

    const checks = [
      { ok: nameOk, label: 'App Name configured' },
      { ok: pkgOk, label: 'Valid Package ID' },
      { ok: iconOk, label: '192 & 512 PNG icons' },
      { ok: codeOk, label: 'HTML entry ready' }
    ];
    const checklist = el('build-checklist');
    checklist.innerHTML = '';
    for (const c of checks) {
      const div = document.createElement('div');
      div.className = 'check-item ' + (c.ok ? 'ok' : 'fail');
      div.textContent = (c.ok ? '✓ ' : '✕ ') + c.label;
      checklist.appendChild(div);
    }

    if (AndroidBridge) {
      el('btn-launch-native-viewer').classList.remove('hidden');
      el('btn-modal-open-fullscreen').classList.remove('hidden');
      el('btn-modal-share-zip').classList.remove('hidden');
      el('btn-modal-install-label').textContent = 'Pin App Icon to Home Screen';
    }
  }

  function renderProjectsList() {
    const container = el('projects-list');
    container.innerHTML = '';
    for (const p of projects) {
      const row = document.createElement('div');
      row.className = 'project-row' + (p.id === activeProject.id ? ' active' : '');

      const left = document.createElement('div');
      left.className = 'project-row-left';
      const img = document.createElement('img');
      img.src = p.config.icon192DataUrl || '';
      img.alt = p.config.appName;
      const meta = document.createElement('div');
      meta.style.minWidth = '0';
      const title = document.createElement('div');
      title.className = 'project-row-title';
      title.textContent = p.config.appName || p.name;
      const sub = document.createElement('div');
      sub.className = 'project-row-sub';
      sub.textContent = `${p.config.packageId} • v${p.config.version}`;
      meta.append(title, sub);
      left.append(img, meta);

      const actions = document.createElement('div');
      actions.className = 'project-row-actions';

      const loadBtn = document.createElement('button');
      loadBtn.className = 'btn-mini';
      loadBtn.type = 'button';
      loadBtn.textContent = p.id === activeProject.id ? 'Active' : 'Open';
      loadBtn.onclick = () => {
        loadProjectIntoUi(p);
        closeModal('modal-projects');
        showToast(`Loaded "${p.config.appName}"`);
      };

      const renBtn = document.createElement('button');
      renBtn.className = 'btn-mini';
      renBtn.type = 'button';
      renBtn.textContent = 'Rename';
      renBtn.onclick = async () => {
        const next = prompt('Rename project / app:', p.config.appName);
        if (next && next.trim()) {
          p.name = next.trim().slice(0, 30);
          p.config.appName = p.name;
          await Storage.saveProject(p);
          if (p.id === activeProject.id) loadProjectIntoUi(p);
          renderProjectsList();
        }
      };

      const delBtn = document.createElement('button');
      delBtn.className = 'btn-mini danger';
      delBtn.type = 'button';
      delBtn.textContent = 'Delete';
      delBtn.onclick = async () => {
        if (projects.length <= 1) {
          showToast('Keep at least one project in workspace');
          return;
        }
        await Storage.deleteProject(p.id);
        projects = projects.filter((x) => x.id !== p.id);
        if (p.id === activeProject.id) {
          loadProjectIntoUi(projects[0]);
        }
        renderProjectsList();
        showToast('Project deleted');
      };

      actions.append(loadBtn, renBtn, delBtn);
      row.append(left, actions);
      container.appendChild(row);
    }
  }

  function renderTemplatesModal() {
    const grid = el('templates-grid');
    grid.innerHTML = '';
    Object.values(Templates).forEach((tpl) => {
      const card = document.createElement('div');
      card.className = 'template-card';
      const info = document.createElement('div');
      const h4 = document.createElement('h4');
      h4.textContent = tpl.name;
      const p = document.createElement('p');
      p.textContent = tpl.description;
      info.append(h4, p);

      const btn = document.createElement('button');
      btn.className = 'btn-primary-sm';
      btn.type = 'button';
      btn.textContent = 'Use';
      btn.onclick = () => {
        activeProject.html = tpl.html;
        activeProject.css = tpl.css;
        activeProject.js = tpl.js;
        activeProject.templateId = tpl.id;
        loadProjectIntoUi(activeProject);
        scheduleSave();
        closeModal('modal-templates');
        showToast(`Loaded "${tpl.name}" template`);
      };
      card.append(info, btn);
      grid.appendChild(card);
    });
  }

  function openModal(id) {
    el(id).classList.remove('hidden');
  }

  function closeModal(id) {
    el(id).classList.add('hidden');
  }

  function updateDynamicPwaManifest(manifestObj, swCode) {
    try {
      const manifestBlob = new Blob([JSON.stringify(manifestObj, null, 2)], { type: 'application/manifest+json' });
      const manifestUrl = URL.createObjectURL(manifestBlob);
      el('dynamic-manifest').setAttribute('href', manifestUrl);
      const themeMeta = document.querySelector('meta[name="theme-color"]');
      if (themeMeta) themeMeta.setAttribute('content', manifestObj.theme_color || '#06B6D4');

      if ('serviceWorker' in navigator && window.location.protocol === 'https:') {
        const swBlob = new Blob([swCode], { type: 'application/javascript' });
        const swUrl = URL.createObjectURL(swBlob);
        navigator.serviceWorker.register(swUrl).catch(() => {});
      }
    } catch (_) {}
  }

  function prepareBuildArtifacts() {
    const manifestObj = Packager.generateManifestObject(activeProject);
    const swCode = Packager.generateServiceWorkerCode(activeProject);
    const standaloneHtml = Packager.compileStandaloneHtml(activeProject, manifestObj);
    const snippets = Packager.generateAndroidSnippets(activeProject);

    const zipEntries = [
      { name: 'index.html', content: standaloneHtml },
      { name: 'manifest.json', content: JSON.stringify(manifestObj, null, 2) },
      { name: 'sw.js', content: swCode },
      { name: 'icons/icon-192.png', bytes: Packager.dataUrlToUint8Array(activeProject.config.icon192DataUrl) },
      { name: 'icons/icon-512.png', bytes: Packager.dataUrlToUint8Array(activeProject.config.icon512DataUrl) },
      { name: 'android/MainActivity.kt', content: snippets.kotlinMain },
      { name: 'android/AndroidManifest.xml', content: snippets.manifestXml },
      { name: 'android/ApkInstallerBridge.kt', content: snippets.installerSnippet },
      { name: '.github/workflows/build-apk.yml', content: snippets.githubWorkflowYml },
      {
        name: 'README.md',
        content: `# ${activeProject.config.appName}\n\nPackage ID: \`${activeProject.config.packageId}\` • Version: \`${activeProject.config.version}\`\n\nBuilt offline with **WebToApp Studio**.\n\n## Build APK via GitHub Actions\n\nPush this folder (\`README.md\`, \`index.html\`, \`.github/workflows/build-apk.yml\`) to a GitHub repository on \`main\` to automatically build \`app-debug.apk\`.\n`
      }
    ];
    const zipBytes = Packager.buildZipUint8Array(zipEntries);
    const slug = (activeProject.config.appName || 'webapp').toLowerCase().replace(/[^a-z0-9]+/g, '-');

    lastBuild = {
      slug,
      manifestObj,
      swCode,
      standaloneHtml,
      zipBytes,
      snippets
    };
    updateDynamicPwaManifest(manifestObj, swCode);
    return lastBuild;
  }

  async function runBuildPipeline(openDialog = true) {
    if (!validateConfigFields()) {
      switchView('config');
      showToast('Fix Package ID or Version before building');
      return;
    }

    if (openDialog) openModal('modal-build');
    el('build-ready-panel').classList.add('hidden');
    el('build-modal-subtitle').textContent = `Building ${activeProject.config.appName} (${activeProject.config.packageId})...`;

    const steps = ['compiling', 'manifest', 'packaging', 'ready'];
    const fill = el('build-progress-fill');
    fill.style.width = '0%';
    document.querySelectorAll('.build-step').forEach((s) => {
      s.classList.remove('active', 'done');
      s.querySelector('.step-state').textContent = 'Pending';
    });

    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const setStep = (idx, stateText) => {
      steps.forEach((key, i) => {
        const node = document.querySelector(`.build-step[data-step="${key}"]`);
        if (i < idx) {
          node.classList.remove('active');
          node.classList.add('done');
          node.querySelector('.step-state').textContent = 'Done';
        } else if (i === idx) {
          node.classList.add('active');
          node.querySelector('.step-state').textContent = stateText;
        }
      });
    };

    setStep(0, 'Inlining...');
    fill.style.width = '25%';
    await wait(240);

    setStep(1, 'Generating...');
    fill.style.width = '55%';
    await wait(240);

    setStep(2, 'Archiving...');
    fill.style.width = '82%';
    const built = prepareBuildArtifacts();
    await wait(260);

    steps.forEach((key) => {
      const node = document.querySelector(`.build-step[data-step="${key}"]`);
      node.classList.remove('active');
      node.classList.add('done');
      node.querySelector('.step-state').textContent = 'Done';
    });
    fill.style.width = '100%';
    el('build-modal-subtitle').textContent = 'Build complete — ready to install or export offline.';
    el('pwa-status-text').textContent = `Built ${built.manifestObj.name} v${activeProject.config.version} (${Math.round(built.zipBytes.length / 1024)} KB bundle).`;

    el('modal-install-icon').src = activeProject.config.icon192DataUrl;
    el('modal-install-name').textContent = activeProject.config.appName;
    el('modal-install-meta').textContent = `${activeProject.config.packageId} • v${activeProject.config.version} • ${activeProject.config.orientation}`;
    el('build-ready-panel').classList.remove('hidden');
    renderExportCodeTab(activeCodeExportTab);
  }

  function renderExportCodeTab(tabKey) {
    activeCodeExportTab = tabKey;
    document.querySelectorAll('.code-export-tab').forEach((b) => {
      b.classList.toggle('active', b.dataset.codeTab === tabKey);
    });
    if (!lastBuild) return;
    const map = {
      kotlin: { name: 'MainActivity.kt', code: lastBuild.snippets.kotlinMain },
      manifest: { name: 'AndroidManifest.xml', code: lastBuild.snippets.manifestXml },
      installer: { name: 'ApkInstallerBridge.kt', code: lastBuild.snippets.installerSnippet },
      workflow: { name: '.github/workflows/build-apk.yml', code: lastBuild.snippets.githubWorkflowYml }
    };
    const item = map[tabKey] || map.kotlin;
    el('export-code-filename').textContent = item.name;
    el('export-code-pre').querySelector('code').textContent = item.code;
  }

  async function triggerInstantInstall() {
    const built = lastBuild || prepareBuildArtifacts();

    if (AndroidBridge) {
      const ok = AndroidBridge.pinStandaloneApp(
        activeProject.id,
        activeProject.config.appName || 'WebApp',
        activeProject.config.themeColor || '#06B6D4',
        activeProject.config.orientation || 'portrait',
        activeProject.config.icon192DataUrl || '',
        Packager.textToBase64(built.standaloneHtml)
      );
      const msg = ok
        ? 'Home Screen shortcut request sent! Confirm on your launcher to install standalone app.'
        : 'Saved standalone app locally. Use "Launch App Fullscreen Now" to open it.';
      el('modal-pwa-feedback').textContent = msg;
      el('pwa-status-text').textContent = msg;
      showToast(ok ? 'Install prompt sent to Android launcher' : 'Saved standalone app');
      return;
    }

    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice;
      const accepted = choice && choice.outcome === 'accepted';
      el('modal-pwa-feedback').textContent = accepted
        ? 'App installed onto your device home screen!'
        : 'Install prompt dismissed. You can install anytime from the browser menu.';
      deferredInstallPrompt = null;
      return;
    }

    el('modal-pwa-feedback').textContent =
      'Standalone manifest.json & Service Worker active! In mobile Chrome, tap Menu (⋮) → "Install app" / "Add to Home screen", or download the standalone HTML below.';
    showToast('Manifest ready — use Chrome "Add to Home screen"');
  }

  function downloadOrSaveFile(filename, mimeType, bytesOrText, isBinary) {
    const base64 = isBinary
      ? Packager.uint8ToBase64(bytesOrText)
      : Packager.textToBase64(bytesOrText);

    if (AndroidBridge) {
      AndroidBridge.saveFile(filename, mimeType, base64);
      showToast(`Saving ${filename}...`);
      return;
    }

    const blob = new Blob([bytesOrText], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`Downloaded ${filename}`);
  }

  async function copyText(text) {
    if (AndroidBridge) {
      AndroidBridge.copyToClipboard('WebToApp Code', text);
      showToast('Copied to clipboard');
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      showToast('Copied to clipboard');
    } catch (_) {
      showToast('Select and copy text manually');
    }
  }

  function bindEvents() {
    // Navigation
    document.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.nav));
    });

    // Editor language tabs
    document.querySelectorAll('.code-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        activeLang = tab.dataset.lang;
        document.querySelectorAll('.code-tab').forEach((t) => {
          t.classList.toggle('active', t === tab);
          t.setAttribute('aria-selected', String(t === tab));
        });
        el('code-editor-textarea').value = activeProject[activeLang] || '';
        updateLineNumbers();
      });
    });

    // Code editor typing & Tab support
    const editor = el('code-editor-textarea');
    editor.addEventListener('input', () => {
      activeProject[activeLang] = editor.value;
      updateLineNumbers();
      scheduleSave();
    });
    editor.addEventListener('scroll', () => {
      el('line-numbers').scrollTop = editor.scrollTop;
    });
    editor.addEventListener('keydown', (e) => {
      if (e.key === 'Tab') {
        e.preventDefault();
        const start = editor.selectionStart;
        const end = editor.selectionEnd;
        editor.value = editor.value.substring(0, start) + '  ' + editor.value.substring(end);
        editor.selectionStart = editor.selectionEnd = start + 2;
        activeProject[activeLang] = editor.value;
        updateLineNumbers();
        scheduleSave();
      }
    });

    // Quick snippets
    document.querySelectorAll('.snippet-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const snippet = chip.dataset.insert.replace(/\\n/g, '\n');
        const start = editor.selectionStart;
        const end = editor.selectionEnd;
        editor.value = editor.value.slice(0, start) + snippet + editor.value.slice(end);
        editor.focus();
        editor.selectionStart = editor.selectionEnd = start + snippet.length;
        activeProject[activeLang] = editor.value;
        updateLineNumbers();
        scheduleSave();
      });
    });

    // File importer (.html, .css, .js)
    el('file-import-input').addEventListener('change', async (e) => {
      const files = Array.from(e.target.files || []);
      if (!files.length) return;
      for (const file of files) {
        const text = await file.text();
        const lower = file.name.toLowerCase();
        if (lower.endsWith('.css')) {
          activeProject.css = text;
          activeLang = 'css';
        } else if (lower.endsWith('.js')) {
          activeProject.js = text;
          activeLang = 'js';
        } else {
          activeProject.html = text;
          activeLang = 'html';
        }
      }
      document.querySelectorAll('.code-tab').forEach((t) => t.classList.toggle('active', t.dataset.lang === activeLang));
      editor.value = activeProject[activeLang] || '';
      updateLineNumbers();
      scheduleSave();
      showToast(`Imported ${files.length} file(s)`);
      e.target.value = '';
    });

    el('btn-run-preview').addEventListener('click', () => switchView('preview'));

    // Config listeners
    el('cfg-app-name').addEventListener('input', (e) => {
      activeProject.config.appName = e.target.value;
      activeProject.name = e.target.value || 'Untitled App';
      el('header-project-name').textContent = activeProject.name;
      scheduleSave();
      updateBuildSummary();
    });

    el('cfg-package-id').addEventListener('input', (e) => {
      activeProject.config.packageId = e.target.value.trim();
      validateConfigFields();
      scheduleSave();
      updateBuildSummary();
    });

    el('cfg-version').addEventListener('input', (e) => {
      activeProject.config.version = e.target.value.trim();
      validateConfigFields();
      scheduleSave();
      updateBuildSummary();
    });

    ['portrait', 'landscape'].forEach((orient) => {
      el('orient-' + orient).addEventListener('click', () => {
        activeProject.config.orientation = orient;
        previewOrient = orient;
        el('orient-portrait').classList.toggle('active', orient === 'portrait');
        el('orient-landscape').classList.toggle('active', orient === 'landscape');
        scheduleSave();
        updateBuildSummary();
      });
    });

    const applyColor = (hex) => {
      if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return;
      activeProject.config.themeColor = hex;
      el('cfg-theme-color').value = hex;
      el('cfg-theme-hex').value = hex.toUpperCase();
      scheduleSave();
      updateBuildSummary();
    };
    el('cfg-theme-color').addEventListener('input', (e) => applyColor(e.target.value));
    el('cfg-theme-hex').addEventListener('input', (e) => applyColor(e.target.value.trim()));
    document.querySelectorAll('.swatch').forEach((sw) => {
      sw.addEventListener('click', () => applyColor(sw.dataset.color));
    });

    // Icon upload & generator
    el('icon-upload-input').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => renderUploadedIconToCanvases(img);
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
      e.target.value = '';
    });

    el('btn-generate-default-icon').addEventListener('click', () => {
      const icons = renderMonogramIcons(activeProject.config.appName, activeProject.config.themeColor);
      activeProject.config.icon192DataUrl = icons.url192;
      activeProject.config.icon512DataUrl = icons.url512;
      el('icon-preview-img').src = icons.url512;
      scheduleSave();
      updateBuildSummary();
      showToast('Generated monogram app icon');
    });

    // Permissions (strictly NO GPS/Location)
    [
      ['perm-camera', 'camera'],
      ['perm-microphone', 'microphone'],
      ['perm-storage', 'storage'],
      ['perm-bluetooth', 'bluetooth']
    ].forEach(([domId, key]) => {
      el(domId).addEventListener('change', (e) => {
        activeProject.config.permissions[key] = e.target.checked;
        scheduleSave();
        updateBuildSummary();
      });
    });

    // Preview & Console
    el('btn-preview-rotate').addEventListener('click', () => {
      previewOrient = previewOrient === 'portrait' ? 'landscape' : 'portrait';
      refreshPreview();
    });
    el('btn-preview-reload').addEventListener('click', refreshPreview);
    el('btn-toggle-console').addEventListener('click', () => {
      el('console-panel').classList.toggle('collapsed');
    });
    el('btn-clear-console').addEventListener('click', () => {
      consoleLogs = [];
      renderConsole();
    });
    document.querySelectorAll('.console-filter').forEach((btn) => {
      btn.addEventListener('click', () => {
        consoleFilter = btn.dataset.level;
        document.querySelectorAll('.console-filter').forEach((b) => b.classList.toggle('active', b === btn));
        renderConsole();
      });
    });

    el('console-eval-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const input = el('console-eval-input');
      const code = input.value.trim();
      if (!code) return;
      input.value = '';
      try {
        const win = el('preview-iframe').contentWindow;
        const result = win ? win.eval(code) : 'Preview not loaded';
        appendConsoleLog('log', `> ${code} => ${typeof result === 'object' ? JSON.stringify(result) : String(result)}`);
      } catch (err) {
        appendConsoleLog('error', `Eval error: ${err.message}`);
      }
    });

    window.addEventListener('message', (event) => {
      const data = event.data;
      if (data && data.source === 'webtoapp-preview') {
        appendConsoleLog(data.level || 'log', data.message || '');
      }
    });

    // Modals
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
    });

    el('btn-open-projects').addEventListener('click', () => {
      renderProjectsList();
      openModal('modal-projects');
    });

    el('btn-create-project').addEventListener('click', async () => {
      const nameInput = el('new-project-name');
      const tplSelect = el('new-project-template');
      const created = createProjectFromTemplate(tplSelect.value, nameInput.value.trim());
      await Storage.saveProject(created);
      projects.unshift(created);
      loadProjectIntoUi(created);
      nameInput.value = '';
      renderProjectsList();
      closeModal('modal-projects');
      showToast(`Created "${created.config.appName}"`);
    });

    el('btn-templates-modal').addEventListener('click', () => {
      renderTemplatesModal();
      openModal('modal-templates');
    });

    // Build & Install triggers
    el('btn-header-build').addEventListener('click', () => runBuildPipeline(true));
    el('btn-main-build-install').addEventListener('click', () => runBuildPipeline(true));

    document.querySelectorAll('.mode-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        const mode = tab.dataset.buildMode;
        document.querySelectorAll('.mode-tab').forEach((t) => t.classList.toggle('active', t === tab));
        el('build-mode-pwa').classList.toggle('active', mode === 'pwa');
        el('build-mode-apk').classList.toggle('active', mode === 'apk');
      });
    });

    document.querySelectorAll('.code-export-tab').forEach((tab) => {
      tab.addEventListener('click', () => renderExportCodeTab(tab.dataset.codeTab));
    });

    el('btn-copy-export-code').addEventListener('click', () => {
      const code = el('export-code-pre').querySelector('code').textContent;
      copyText(code);
    });

    el('btn-modal-install-pwa').addEventListener('click', triggerInstantInstall);
    el('btn-direct-pwa-install').addEventListener('click', async () => {
      await runBuildPipeline(true);
    });

    const launchFullscreen = () => {
      const built = lastBuild || prepareBuildArtifacts();
      if (AndroidBridge) {
        AndroidBridge.launchStandaloneApp(
          activeProject.id,
          activeProject.config.appName || 'WebApp',
          activeProject.config.themeColor || '#06B6D4',
          activeProject.config.orientation || 'portrait',
          Packager.textToBase64(built.standaloneHtml)
        );
      }
    };
    el('btn-modal-open-fullscreen').addEventListener('click', launchFullscreen);
    el('btn-launch-native-viewer').addEventListener('click', launchFullscreen);

    const exportZip = () => {
      const built = lastBuild || prepareBuildArtifacts();
      downloadOrSaveFile(`${built.slug}-webtoapp.zip`, 'application/zip', built.zipBytes, true);
    };
    const exportHtml = () => {
      const built = lastBuild || prepareBuildArtifacts();
      downloadOrSaveFile(`${built.slug}-standalone.html`, 'text/html', built.standaloneHtml, false);
    };

    el('btn-modal-download-zip').addEventListener('click', exportZip);
    el('btn-direct-zip-export').addEventListener('click', exportZip);
    el('btn-modal-download-html').addEventListener('click', exportHtml);
    el('btn-direct-html-export').addEventListener('click', exportHtml);

    el('btn-modal-share-zip').addEventListener('click', () => {
      const built = lastBuild || prepareBuildArtifacts();
      if (AndroidBridge) {
        AndroidBridge.shareFile(`${built.slug}-webtoapp.zip`, 'application/zip', Packager.uint8ToBase64(built.zipBytes));
      }
    });

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      el('pwa-status-text').textContent = 'Browser install prompt ready! Tap Install Standalone App.';
    });
  }

  async function init() {
    await Storage.init();
    projects = await Storage.getAllProjects();
    if (!projects.length) {
      const starter = createProjectFromTemplate('counter', 'Pulse Counter');
      await Storage.saveProject(starter);
      projects = [starter];
    }
    const activeId = Storage.getActiveProjectId();
    const found = projects.find((p) => p.id === activeId) || projects[0];
    bindEvents();
    loadProjectIntoUi(found);
  }

  document.addEventListener('DOMContentLoaded', init);
})();
