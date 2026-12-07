(function () {
  const STORAGE_KEY = "butlerTaskListDraft";
  const TASK_STATUS_KEY = "butlerTaskStatusMap";
  const TASK_STATUS_API = "/api/task-status";
  const DATA_URL = "/data/brake-guidance-tasks-v1.0.json";
  const PIC_SAMPLE_ALIAS = {
    "Abnormal Log": "Abnormal Log1.png",
    "BCM Plug1": "BCM Plug1_Plug2.png",
    "BCM Plug2": "BCM Plug1_Plug2.png",
    HDLC1: "HDLC1_2.png",
    HDLC2: "HDLC1_2.png",
    "IPM J1": "IPM J1_J4_J5_J6.png",
    "IPM J4": "IPM J1_J4_J5_J6.png",
    "IPM J5": "IPM J1_J4_J5_J6.png",
    "IPM J6": "IPM J1_J4_J5_J6.png",
    "IPM PN": "IPM PN_SN.png",
    "IPM SN": "IPM PN_SN.png",
    J100A: "J100A_101_102.png",
    J100B: "J100A_101_102.png",
    J101: "J100A_101_102.png",
    J102: "J100A_101_102.png",
    继电器1: "继电器1_2_3_4.png",
    继电器2: "继电器1_2_3_4.png",
    继电器3: "继电器1_2_3_4.png",
    继电器4: "继电器1_2_3_4.png",
  };
  const PIC_SAMPLE_EXACT = new Set([
    "13CP SN", "16CP SN", "20CP SN", "A71", "BCCP SN", "BCM SN", "BPCP SN", "DBTV SN",
    "EBV PIPE", "EBV PLUG", "EBV SOCKET", "EBV铭牌", "EPCU SW", "ERCP SN", "IPM J6C",
    "IPM Socket", "J103", "LCDM Plug", "LCDM SW", "LCDM铭牌", "LOCO Number", "MB04B MMI",
    "PSJB SN", "U99", "WSP SN", "总风滤芯", "继电器箱", "辅助模块",
  ]);

  function normalizePicLabelVariant(label) {
    let s = String(label || "").trim();
    [["EBVA", "EBV"], ["EBVB", "EBV"], ["LCDMA", "LCDM"], ["LCDMB", "LCDM"]].forEach(([pref, repl]) => {
      if (s.startsWith(pref)) s = repl + s.slice(pref.length);
    });
    return s;
  }

  function resolvePicSampleFileForLabel(label) {
    const raw = String(label || "").trim();
    if (!raw) return "";
    if (PIC_SAMPLE_ALIAS[raw]) return PIC_SAMPLE_ALIAS[raw];
    if (PIC_SAMPLE_EXACT.has(raw)) return `${raw}.png`;
    const normalized = normalizePicLabelVariant(raw);
    if (normalized !== raw) {
      if (PIC_SAMPLE_ALIAS[normalized]) return PIC_SAMPLE_ALIAS[normalized];
      if (PIC_SAMPLE_EXACT.has(normalized)) return `${normalized}.png`;
    }
    return "";
  }

  function resolvePicSampleFileForRow(row) {
    const buttons = Array.isArray(row && row.buttons) ? row.buttons : [];
    for (let i = 0; i < buttons.length; i += 1) {
      const file = resolvePicSampleFileForLabel(buttons[i] && buttons[i].label);
      if (file) return file;
    }
    return "";
  }

  let guidanceDoc = null;
  let guidanceRows = [];
  let lang = "zh";
  let activeIssueRowId = "";
  let lastClientGeo = null;
  let schematicZoom = 1;
  let pinchActive = false;
  let pinchStartDistance = 0;
  let pinchStartZoom = 1;
  const SCHEMATIC_ZOOM_MIN = 1;
  const SCHEMATIC_ZOOM_MAX = 3;
  const SCHEMATIC_ZOOM_STEP = 0.25;

  const i18n = {
    zh: {
      back: "← 返回",
      title: "任务列表",
      basicInfo: "基本信息",
      subtask: "子任务",
      employee: "员工工号",
      depot: "服务地点",
      project: "项目编号",
      train: "车号",
      trainModel: "车型",
      maint: "修程",
      deadline: "截止日期",
      taskid: "主任务 ID",
      mileage: "公里数",
      mileagePlaceholder: "请输入公里数",
      mileageRequired: "请填写公里数",
      mileageInvalid: "公里数格式无效",
      colSeq: "序号",
      colDesc: "操作说明",
      colUpload: "上传图片",
      save: "保存",
      submit: "提交",
      saved: "已保存草稿",
      submitted: "已提交",
      savedToDoing: "已保存，任务状态已更新为 Doing",
      submitNeedAllUploads: "请先完成本任务全部图片上传后再提交",
      submitReady: "全部图片已上传，可提交",
      submitPendingPrefix: "还需上传图片：",
      uploadFail: "上传失败",
      locating: "正在获取定位...",
      locationNeedHttps: "当前网络环境限制定位（iPhone 需 HTTPS 或 localhost）",
      locationDenied: "定位权限被拒绝，请在浏览器设置中允许定位",
      locationTimeout: "定位超时，已继续上传",
      locationFailed: "定位获取失败，已继续上传",
      reportIssue: "检查结果",
      issueDialogTitle: "检查结果",
      issueDialogHelp: "请选择本项检查结果。发现异常需选择等级并填写说明；无此设备无需说明。",
      issuePlaceholder: "请描述异常现象或无法检测的原因",
      issuePlaceholderAbnormal: "请描述异常现象",
      issuePlaceholderUndetectable: "请说明无法检测的原因",
      issueStatusPlaceholder: "请选择检查结果",
      issueStatusOk: "检查正常",
      issueStatusAbnormal: "发现异常",
      issueStatusUndetectable: "无法检测",
      issueStatusNoEquipment: "无此设备",
      issueNeedStatus: "请先选择检查结果",
      issueNeedDetail: "请填写异常现象或无法检测的原因",
      issueSeverityPlaceholder: "请选择异常等级",
      issueSeveritySevere: "严重",
      issueSeverityModerate: "中等",
      issueSeverityMinor: "一般",
      issueSeverityUndetectable: "无法检查",
      issueNeedSeverity: "请选择异常等级",
      submitNeedAllResults: "请先完成本任务全部检查结果后再提交",
      issueSave: "保存",
      issueCancel: "取消",
      issueSaved: "检查结果已保存",
      issueCleared: "检查结果已清除",
      issueNotePrefix: "",
      schematicTitle: "位置示意图",
      zoomReset: "重置",
      close: "关闭",
      filterHint:
        "依据 GL-CN-FS-020-BRAKE-004《作业指导书》",
      maintC1C3: "C1～C3",
      maintC4C6: "C4～C6",
      schematicLink: "（点击可查看机车位置示意图）",
      noUpload: "无需上传",
    },
    en: {
      back: "← Back",
      title: "Task List",
      basicInfo: "Basic Info",
      subtask: "Subtask",
      employee: "Employee ID",
      depot: "Service Location",
      project: "Project No.",
      train: "Train No.",
      trainModel: "Model",
      maint: "Maintenance Type",
      deadline: "Deadline",
      taskid: "Main Task ID",
      mileage: "Mileage (km)",
      mileagePlaceholder: "Enter mileage",
      mileageRequired: "Mileage is required",
      mileageInvalid: "Invalid mileage",
      colSeq: "No.",
      colDesc: "Instructions",
      colUpload: "Upload",
      save: "Save",
      submit: "Submit",
      saved: "Draft saved",
      submitted: "Submitted",
      savedToDoing: "Saved. Task status moved to Doing",
      submitNeedAllUploads: "Upload all required photos before submitting",
      submitReady: "All required photos uploaded. Ready to submit",
      submitPendingPrefix: "Photos remaining: ",
      uploadFail: "Upload failed",
      locating: "Getting location...",
      locationNeedHttps: "Location is blocked in current context (iPhone needs HTTPS or localhost)",
      locationDenied: "Location permission denied. Please allow location in browser settings",
      locationTimeout: "Location timeout, upload continued",
      locationFailed: "Location failed, upload continued",
      reportIssue: "Inspection Result",
      issueDialogTitle: "Inspection Result",
      issueDialogHelp: "Select the inspection result. Abnormal requires severity and details; Unable to inspect requires details; No such equipment needs no details.",
      issuePlaceholder: "Describe the abnormality or why it cannot be inspected",
      issuePlaceholderAbnormal: "Describe the abnormality",
      issuePlaceholderUndetectable: "Explain why it cannot be inspected",
      issueStatusPlaceholder: "Select inspection result",
      issueStatusOk: "Normal",
      issueStatusAbnormal: "Abnormal",
      issueStatusUndetectable: "Unable to inspect",
      issueStatusNoEquipment: "No such equipment",
      issueNeedStatus: "Please select an inspection result",
      issueNeedDetail: "Please describe the abnormality or why it cannot be inspected",
      issueSeverityPlaceholder: "Select severity",
      issueSeveritySevere: "Severe",
      issueSeverityModerate: "Moderate",
      issueSeverityMinor: "Minor",
      issueSeverityUndetectable: "Unable to inspect",
      issueNeedSeverity: "Please select severity",
      submitNeedAllResults: "Complete all inspection results before submitting",
      issueSave: "Save",
      issueCancel: "Cancel",
      issueSaved: "Inspection result saved",
      issueCleared: "Inspection result cleared",
      issueNotePrefix: "",
      schematicTitle: "Schematic",
      zoomReset: "Reset",
      close: "Close",
      filterHint:
        "Tasks follow the work instruction and current Maintenance Type. Basic info is read-only.",
      maintC1C3: "C1–C3",
      maintC4C6: "C4–C6",
      schematicLink: "(tap for locomotive schematic)",
      noUpload: "No upload",
    },
  };

  function getMaintType() {
    const el = document.getElementById("f-maint-type");
    const raw = String((el && el.value) || "").trim().toLowerCase().replace(/[/\s_-]/g, "");
    if (raw === "c1" || raw === "c2" || raw === "c3" || raw === "c1c3") return raw === "c1c3" ? "c1" : raw;
    if (raw === "c4" || raw === "c5" || raw === "c6" || raw === "c4c6") return raw === "c4c6" ? "c4" : raw;
    return "c4";
  }

  function displayMaintLabel(raw) {
    const v = String(raw || "").trim().toLowerCase().replace(/[/\s_-]/g, "");
    if (v === "c1c3") return "C1～C3";
    if (v === "c4c6") return "C4～C6";
    if (["c1", "c2", "c3", "c4", "c5", "c6"].includes(v)) return v.toUpperCase();
    return String(raw || "").toUpperCase() || "-";
  }

  function extractModelToken(raw) {
    const s = String(raw || "").trim().toUpperCase().replace(/\s+/g, "");
    if (!s) return "";
    const compact = s.replace(/[-_]/g, "");
    const known = ["FXD1B", "FXD3", "FXN3C", "FXN5C", "FXN3", "FXD1", "HXD1C", "HXD1B", "HXD1D", "HXD3CA", "HXD3D", "HXD3C", "HXD3B", "HXD3", "HXD1", "SS4G"];
    for (let i = 0; i < known.length; i += 1) {
      const model = known[i];
      if (compact === model) return model;
      if (compact.startsWith(model) && /^\d/.test(compact.slice(model.length))) return model;
    }
    return compact.slice(0, 4) || compact;
  }

  function selectTemplateKey(modelOrTrainNo, maint) {
    const modelToken = extractModelToken(modelOrTrainNo);
    const maintCode = String(maint || "").trim().toUpperCase().replace(/[/\s_-]/g, "");
    const rules = (((guidanceDoc || {}).templateSelection || {}).rules || [])
      .slice()
      .sort((a, b) => Number(a.priority || 0) - Number(b.priority || 0));
    for (let i = 0; i < rules.length; i += 1) {
      const rule = rules[i];
      const models = Array.isArray(rule.models) ? rule.models : [];
      const maints = Array.isArray(rule.maintenance) ? rule.maintenance : [];
      const modelOk = models.indexOf("*") >= 0 || models.some((m) => String(m || "").toUpperCase() === modelToken);
      const maintOk = maints.some((m) => String(m || "").toUpperCase().replace(/[/\s_-]/g, "") === maintCode);
      if (modelOk && maintOk && rule.template) return String(rule.template);
    }
    if (maintCode === "C1" || maintCode === "C2" || maintCode === "C3") return "6Axle+C1C2C3";
    return "6Axle+C4C5C6";
  }

  function getTrainNoForTemplate() {
    const modelEl = document.getElementById("f-train-model");
    if (modelEl && String(modelEl.value || "").trim()) return String(modelEl.value).trim();
    const el = document.getElementById("f-train");
    if (el && String(el.value || "").trim()) return String(el.value).trim();
    const q = new URLSearchParams(window.location.search);
    return String(q.get("trainNo") || q.get("vehicleNo") || q.get("trainModel") || "").trim();
  }

  function refreshGuidanceRowsFromDoc() {
    if (!guidanceDoc || !guidanceDoc.templates) {
      guidanceRows = [];
      return;
    }
    const key = selectTemplateKey(getTrainNoForTemplate(), getMaintType());
    const tpl = guidanceDoc.templates[key];
    guidanceRows = Array.isArray(tpl && tpl.rows) ? tpl.rows : [];
  }

  function visibleRows() {
    refreshGuidanceRowsFromDoc();
    return guidanceRows.map((row) => ({
      ...row,
      displaySeq: row.seq,
    }));
  }

  function syncMaintDisplay() {
    const hidden = document.getElementById("f-maint-type");
    const label = document.getElementById("f-maint-type-label");
    if (!hidden || !label) return;
    const t = i18n[lang];
    label.value = displayMaintLabel(hidden.value);
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderTable() {
    const tbody = document.getElementById("guidance-tbody");
    if (!tbody) return;
    const rows = visibleRows();
    const t = i18n[lang];
    const hint = document.getElementById("tl-filter-hint");
    if (hint) {
      hint.hidden = true;
      hint.textContent = "";
    }

    if (rows.length === 0) {
      tbody.innerHTML =
        '<tr><td colspan="3" style="text-align:center;color:#71717a;padding:1rem">—</td></tr>';
      return;
    }

    const parts = [];
    rows.forEach((row) => {
      const descHtml = buildDescCell(row);
      const uploadHtml = buildUploadCell(row);
      parts.push(
        `<tr data-row-id="${escapeHtml(row.id)}"><td>${escapeHtml(row.displaySeq || row.seq)}</td><td class="tl-desc-cell">${descHtml}</td><td class="tl-upload-cell">${uploadHtml}</td></tr>`
      );
    });
    tbody.innerHTML = parts.join("");
    tbody.querySelectorAll(".tl-upload-slot[data-slot]").forEach(bindSlot);
    tbody.querySelectorAll(".tl-issue-btn[data-issue-row]").forEach((btn) => {
      btn.addEventListener("click", () => {
        openIssueDialog(btn.getAttribute("data-issue-row") || "");
      });
    });
    refreshIssueNotes();
    tbody.querySelectorAll(".tl-desc-btn[data-schematic]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const imgUrl = btn.getAttribute("data-schematic");
        const dlg = document.getElementById("dlg-schematic");
        const img = dlg?.querySelector("img");
        const title = dlg?.querySelector("#schematic-title");
        if (img && imgUrl) {
          img.src = imgUrl;
          img.alt = lang === "zh" ? "位置示意图" : "Schematic";
        }
        if (title) title.textContent = i18n[lang].schematicTitle;
        resetSchematicZoom();
        dlg?.showModal();
      });
    });
  }

  function buildDescCell(row) {
    const text = escapeHtml(row.description);
    const sampleFile = resolvePicSampleFileForRow(row);
    if (sampleFile) {
      const link = lang === "zh" ? "获取帮助" : "Get help";
      const imgUrl = `/PicSamples/${encodeURIComponent(sampleFile)}`;
      return `<span class="tl-desc-text">${text}</span><button type="button" class="tl-desc-btn tl-desc-btn--inline" data-schematic="${escapeHtml(imgUrl)}">${escapeHtml(link)}</button>`;
    }
    return text;
  }

  function buildUploadCell(row) {
    const btns = row.buttons || [];
    let uploadPart = "";
    if (!btns.length) {
      if (row.uploadHint) {
        uploadPart = `<span class="tl-upload-na">${escapeHtml(row.uploadHint)}</span>`;
      } else {
        const na = i18n[lang].noUpload;
        uploadPart = `<span class="tl-upload-na">${escapeHtml(na)}</span>`;
      }
    } else if (btns.length === 1) {
      uploadPart = wrapSlot(btns[0].slot, btns[0].label, 0);
    } else {
      const inner = btns.map((b, i) => wrapSlot(b.slot, b.label, i)).join("");
      uploadPart = `<div class="tl-upload-row">${inner}</div>`;
    }
    return `<div class="tl-upload-stack">${uploadPart}${buildIssueCell(row.id)}</div>`;
  }

  function buildIssueCell(rowId) {
    const t = i18n[lang];
    const safeId = escapeHtml(rowId || "");
    return `<div class="tl-issue-wrap">
      <div class="tl-issue-note" data-issue-note="${safeId}"></div>
      <button type="button" class="tl-issue-btn" data-issue-row="${safeId}">${escapeHtml(t.reportIssue)}</button>
    </div>`;
  }

  function normalizeAbnormalSeverity(raw) {
    const s = String(raw || "").trim().toLowerCase();
    if (s === "severe" || s === "moderate" || s === "minor") return s;
    return "";
  }

  function normalizeIssueRecord(raw) {
    if (!raw || typeof raw !== "object") return null;
    const text = String(raw.text || "").trim();
    let status = String(raw.status || "").trim().toLowerCase();
    if (status === "normal") status = "ok";
    const severity = normalizeAbnormalSeverity(raw.severity);
    if (
      status === "ok"
      || status === "abnormal"
      || status === "undetectable"
      || status === "no_equipment"
    ) {
      const row = { status, text, updatedAt: String(raw.updatedAt || "") };
      if (status === "abnormal" && severity) row.severity = severity;
      return row;
    }
    if (text) {
      const row = { status: "abnormal", text, updatedAt: String(raw.updatedAt || "") };
      if (severity) row.severity = severity;
      return row;
    }
    return null;
  }

  function isIssueComplete(raw) {
    const rec = normalizeIssueRecord(raw);
    if (!rec) return false;
    if (rec.status === "ok" || rec.status === "no_equipment") return true;
    if (rec.status === "abnormal") return !!rec.severity && rec.text.length > 0;
    return rec.text.length > 0;
  }

  function inspectionStatusLabel(status) {
    const t = i18n[lang];
    if (status === "ok") return t.issueStatusOk;
    if (status === "abnormal") return t.issueStatusAbnormal;
    if (status === "undetectable") return t.issueStatusUndetectable;
    if (status === "no_equipment") return t.issueStatusNoEquipment;
    return "";
  }

  function abnormalSeverityLabel(severity) {
    const t = i18n[lang];
    if (severity === "severe") return t.issueSeveritySevere;
    if (severity === "moderate") return t.issueSeverityModerate;
    if (severity === "minor") return t.issueSeverityMinor;
    return "";
  }

  function issueNoteDisplay(rec) {
    const item = normalizeIssueRecord(rec);
    if (!item) return "";
    const label = inspectionStatusLabel(item.status);
    if (item.status === "ok" || item.status === "no_equipment") return label;
    if (item.status === "abnormal") {
      const sev = abnormalSeverityLabel(item.severity);
      const head = sev ? `${label}（${sev}）` : label;
      if (!item.text) return head;
      return `${head}：${item.text}`;
    }
    if (!item.text) return label;
    return `${label}：${item.text}`;
  }

  function refreshIssueNotes() {
    const store = window.__issueRecords || {};
    document.querySelectorAll("[data-issue-note]").forEach((el) => {
      const rowId = el.getAttribute("data-issue-note") || "";
      const text = issueNoteDisplay(store[rowId]);
      el.textContent = text.length > 44 ? text.slice(0, 44) + "..." : text;
    });
    document.querySelectorAll("[data-issue-row]").forEach((el) => {
      const rowId = el.getAttribute("data-issue-row") || "";
      const rec = normalizeIssueRecord(store[rowId]);
      const complete = isIssueComplete(store[rowId]);
      el.classList.toggle("is-filled", complete);
      el.classList.toggle("is-ok", complete && rec?.status === "ok");
      el.classList.toggle("is-abnormal", complete && rec?.status === "abnormal");
      el.classList.toggle("is-undetectable", complete && rec?.status === "undetectable");
      el.classList.toggle("is-no-equipment", complete && rec?.status === "no_equipment");
    });
  }

  function wrapSlot(slotId, label, idx) {
    const inputId = `f-${slotId.replace(/[^a-zA-Z0-9-_]/g, "_")}-${idx}`;
    return `<div class="tl-upload-slot" data-slot="${escapeHtml(slotId)}">
      <input class="tl-file" type="file" id="${inputId}" accept="image/*" />
      <label class="tl-upload-btn" for="${inputId}">${escapeHtml(label)}</label>
      <div class="tl-thumb" hidden>
        <img alt="" />
        <div class="tl-thumb__meta"></div>
      </div>
    </div>`;
  }

  function applyLang() {
    const t = i18n[lang];
    const back = document.getElementById("tl-back");
    const title = document.getElementById("tl-page-title");
    const langBtn = document.getElementById("tl-lang");
    if (back) back.textContent = t.back;
    if (title) title.textContent = t.title;
    if (langBtn) langBtn.textContent = lang === "zh" ? "CN/EN" : "EN/CN";

    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const k = el.getAttribute("data-i18n");
      const map = {
        depot: t.depot,
        employee: t.employee,
        project: t.project,
        train: t.train,
        trainModel: t.trainModel,
        maint: t.maint,
        deadline: t.deadline,
        taskid: t.taskid,
        mileage: t.mileage,
        "col-seq": t.colSeq,
        "col-desc": t.colDesc,
        "col-upload": t.colUpload,
      };
      if (map[k]) el.textContent = map[k];
    });

    const hBasic = document.getElementById("basic-info-title");
    const hSub = document.getElementById("subtask-title");
    if (hBasic) hBasic.textContent = t.basicInfo;
    if (hSub) hSub.textContent = t.subtask;

    const btnSave = document.getElementById("btn-save");
    const btnSubmit = document.getElementById("btn-submit");
    if (btnSave) btnSave.textContent = t.save;
    if (btnSubmit) btnSubmit.textContent = t.submit;

    const mileageEl = document.getElementById("f-mileage");
    if (mileageEl) mileageEl.placeholder = t.mileagePlaceholder || "";

    const st = document.getElementById("schematic-title");
    const cl = document.getElementById("dlg-close");
    const zr = document.getElementById("dlg-zoom-reset");
    const issueTitle = document.getElementById("issue-title");
    const issueHelp = document.getElementById("issue-help");
    const issueStatus = document.getElementById("issue-status");
    const issueSeverity = document.getElementById("issue-severity");
    const issueSeverityLabel = document.getElementById("issue-severity-label");
    const issueText = document.getElementById("issue-text");
    const issueSave = document.getElementById("issue-save");
    const issueCancel = document.getElementById("issue-cancel");
    if (st) st.textContent = t.schematicTitle;
    if (cl) cl.textContent = t.close;
    if (zr) zr.textContent = t.zoomReset;
    if (issueTitle) issueTitle.textContent = t.issueDialogTitle;
    if (issueHelp) issueHelp.textContent = t.issueDialogHelp;
    if (issueStatus) {
      const options = [
        ["ok", t.issueStatusOk],
        ["abnormal", t.issueStatusAbnormal],
        ["no_equipment", t.issueStatusNoEquipment],
      ];
      const prevStatus = String(issueStatus.value || "").trim();
      issueStatus.innerHTML = options
        .map(([value, label]) => `<option value="${value}">${escapeHtml(label)}</option>`)
        .join("");
      issueStatus.value = ["ok", "abnormal", "undetectable", "no_equipment"].includes(prevStatus)
        ? prevStatus
        : "ok";
    }
    if (issueSeverityLabel) issueSeverityLabel.textContent = t.issueSeverityPlaceholder;
    if (issueSeverity) {
      const sevOpts = [
        ["", t.issueSeverityPlaceholder],
        ["severe", t.issueSeveritySevere],
        ["moderate", t.issueSeverityModerate],
        ["minor", t.issueSeverityMinor],
        ["undetectable", t.issueSeverityUndetectable],
      ];
      const prev = issueSeverity.value;
      issueSeverity.innerHTML = sevOpts
        .map(([value, label]) => `<option value="${value}">${escapeHtml(label)}</option>`)
        .join("");
      issueSeverity.value = prev;
    }
    if (issueText) issueText.setAttribute("placeholder", t.issuePlaceholder);
    if (issueSave) issueSave.textContent = t.issueSave;
    if (issueCancel) issueCancel.textContent = t.issueCancel;

    syncMaintDisplay();
    renderTable();
    updateSubmitButtonState();
  }

  function updateSchematicZoomUI() {
    const dlg = document.getElementById("dlg-schematic");
    const img = dlg?.querySelector("img");
    const level = document.getElementById("dlg-zoom-level");
    const zoomInBtn = document.getElementById("dlg-zoom-in");
    const zoomOutBtn = document.getElementById("dlg-zoom-out");
    if (img) {
      img.style.transform = "none";
      img.style.width = `${schematicZoom * 100}%`;
    }
    if (level) level.textContent = `${Math.round(schematicZoom * 100)}%`;
    if (zoomInBtn) zoomInBtn.disabled = schematicZoom >= SCHEMATIC_ZOOM_MAX;
    if (zoomOutBtn) zoomOutBtn.disabled = schematicZoom <= SCHEMATIC_ZOOM_MIN;
  }

  function setSchematicZoom(nextZoom, anchorPoint) {
    const fig = document.querySelector("#dlg-schematic .tl-modal__fig");
    const img = document.querySelector("#dlg-schematic .tl-modal__fig img");
  
    if (!fig || !img) return;
  
    const oldZoom = schematicZoom;
    const newZoom = Math.max(
      SCHEMATIC_ZOOM_MIN,
      Math.min(SCHEMATIC_ZOOM_MAX, nextZoom)
    );
  
    // ====== 1. 记录缩放前几何信息（关键） ======
    const figRect = fig.getBoundingClientRect();
    const imgRectBefore = img.getBoundingClientRect();
  
    let anchorLocalX = null;
    let anchorLocalY = null;
    let anchorU = null;
    let anchorV = null;
  
    if (anchorPoint) {
      // anchor 在 fig 内的位置
      anchorLocalX = anchorPoint.clientX - figRect.left;
      anchorLocalY = anchorPoint.clientY - figRect.top;
  
      // anchor 在 img 内的比例位置（0~1）
      const rawU =
        (anchorPoint.clientX - imgRectBefore.left) /
        Math.max(imgRectBefore.width, 1);
      const rawV =
        (anchorPoint.clientY - imgRectBefore.top) /
        Math.max(imgRectBefore.height, 1);
  
      anchorU = Math.max(0, Math.min(1, rawU));
      anchorV = Math.max(0, Math.min(1, rawV));
    }
  
    schematicZoom = newZoom;
    updateSchematicZoomUI();
  
    if (
      anchorLocalX == null ||
      anchorLocalY == null ||
      anchorU == null ||
      anchorV == null ||
      oldZoom <= 0
    ) {
      return;
    }
  
    // ====== 2. 缩放后重新定位 ======
    requestAnimationFrame(() => {
      const imgRectAfter = img.getBoundingClientRect();
      const figRectAfter = fig.getBoundingClientRect();
  
      const contentX =
        anchorU * imgRectAfter.width +
        (imgRectAfter.left - figRectAfter.left);
  
      const contentY =
        anchorV * imgRectAfter.height +
        (imgRectAfter.top - figRectAfter.top);
  
      fig.scrollLeft = contentX - anchorLocalX;
      fig.scrollTop = contentY - anchorLocalY;
    });
  }

  function resetSchematicZoom() {
    schematicZoom = SCHEMATIC_ZOOM_MIN;
    pinchActive = false;
    const fig = document.querySelector("#dlg-schematic .tl-modal__fig");
    if (fig) {
      fig.scrollTop = 0;
      fig.scrollLeft = 0;
    }
    updateSchematicZoomUI();
  }

  function touchDistance(t0, t1) {
    const dx = t1.clientX - t0.clientX;
    const dy = t1.clientY - t0.clientY;
    return Math.hypot(dx, dy);
  }

  function touchMidpoint(t0, t1) {
    return {
      clientX: (t0.clientX + t1.clientX) / 2,
      clientY: (t0.clientY + t1.clientY) / 2,
    };
  }

  function bindSchematicPinch() {
    const fig = document.querySelector("#dlg-schematic .tl-modal__fig");
    if (!fig || fig.dataset.pinchBound === "1") return;
    fig.dataset.pinchBound = "1";
  
    fig.addEventListener(
      "touchstart",
      (e) => {
        if (e.touches.length === 2) {
          pinchActive = true;
          pinchStartDistance = touchDistance(e.touches[0], e.touches[1]);
          pinchStartZoom = schematicZoom;
          e.preventDefault();
        }
      },
      { passive: false }
    );
  
    fig.addEventListener(
      "touchmove",
      (e) => {
        if (!pinchActive || e.touches.length !== 2) return;
  
        const d = touchDistance(e.touches[0], e.touches[1]);
        if (!pinchStartDistance) return;
  
        const scale = d / pinchStartDistance;
        const midpoint = touchMidpoint(e.touches[0], e.touches[1]);
  
        setSchematicZoom(pinchStartZoom * scale, midpoint);
  
        e.preventDefault();
      },
      { passive: false }
    );
  
    fig.addEventListener("touchend", () => {
      pinchActive = false;
      pinchStartDistance = 0;
    });
  
    fig.addEventListener("touchcancel", () => {
      pinchActive = false;
      pinchStartDistance = 0;
    });
  }

  function toast(msg) {
    const el = document.getElementById("tl-toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("is-show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove("is-show"), 2200);
  }

  function sanitizeMileageKmDigits(raw) {
    const digits = String(raw ?? "").replace(/\D/g, "");
    if (!digits) return "";
    const trimmed = digits.replace(/^0+(?=\d)/, "");
    const normalized = trimmed || "0";
    return normalized.length > 7 ? normalized.slice(0, 7) : normalized;
  }

  function normalizeMileageKm(raw) {
    const text = sanitizeMileageKmDigits(raw);
    if (!text) return null;
    const num = Number(text);
    if (!Number.isFinite(num) || !Number.isInteger(num) || num < 0 || num > 9999999) return null;
    return num;
  }

  function bindMileageInput() {
    const mileageEl = document.getElementById("f-mileage");
    if (!mileageEl || mileageEl.dataset.mileageBound) return;
    mileageEl.dataset.mileageBound = "1";
    mileageEl.addEventListener("input", () => {
      const next = sanitizeMileageKmDigits(mileageEl.value);
      if (mileageEl.value !== next) mileageEl.value = next;
    });
  }

  function validateMileageFormat() {
    const el = document.getElementById("f-mileage");
    const raw = el ? el.value : "";
    if (!String(raw || "").trim()) return true;
    if (normalizeMileageKm(raw) != null) return true;
    toast(i18n[lang].mileageInvalid);
    return false;
  }

  function validateMileageForSubmit() {
    const el = document.getElementById("f-mileage");
    const raw = el ? el.value : "";
    const n = normalizeMileageKm(raw);
    if (n != null) return true;
    if (!String(raw || "").trim()) {
      toast(i18n[lang].mileageRequired);
      return false;
    }
    toast(i18n[lang].mileageInvalid);
    return false;
  }

  function collectBasicInfo() {
    const mileageKm = normalizeMileageKm(document.getElementById("f-mileage")?.value);
    return {
      employeeId: document.getElementById("f-employee-id")?.value ?? "",
      depot: document.getElementById("f-depot")?.value ?? "",
      project: document.getElementById("f-project")?.value ?? "",
      train: document.getElementById("f-train")?.value ?? "",
      maintenanceType: getMaintType(),
      deadline: document.getElementById("f-deadline")?.value ?? "",
      mainTaskId: document.getElementById("f-task-id")?.value ?? "",
      ...(mileageKm != null ? { mileageKm } : {}),
    };
  }

  function collectUploadState() {
    return window.__uploadRecords || {};
  }

  function formatIssueResultForSubmit(rec) {
    const item = normalizeIssueRecord(rec);
    if (!item) return null;
    const text = String(item.text || "").trim();
    let label = inspectionStatusLabel(item.status);
    if (item.status === "abnormal" && item.severity) {
      const sev = abnormalSeverityLabel(item.severity);
      if (sev) label = `${label}（${sev}）`;
    }
    if (!label) return text;
    if (item.status === "ok" || item.status === "no_equipment") {
      return text && text !== label ? `${label}：${text}` : label;
    }
    return text && text !== label ? `${label}：${text}` : label;
  }

  async function syncIssueDraftToServer() {
    if (!validateMileageFormat()) return;
    const basic = collectBasicInfo();
    const taskId = String(basic.taskId || basic.mainTaskId || "").trim();
    if (!taskId) return;
    const body = {
      basicInfo: { ...basic, taskId },
      uploads: collectUploadState(),
      issues: collectIssueState(),
      allowEmptyUploads: true,
    };
    try {
      const res = await fetch("/api/task-draft", {
        method: "POST",
        headers: { "Content-Type": "application/json", accept: "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) return;
      const serverIssues = data.issues && typeof data.issues === "object" ? data.issues : null;
      if (serverIssues) {
        window.__issueRecords = window.__issueRecords || {};
        Object.entries(serverIssues).forEach(([rowId, item]) => {
          const rec = normalizeIssueRecord(item);
          if (!rec) return;
          const local = normalizeIssueRecord(window.__issueRecords[rowId]);
          if (local && rec.status === "abnormal" && !rec.severity && local.severity) {
            window.__issueRecords[rowId] = { ...rec, severity: local.severity };
          } else {
            window.__issueRecords[rowId] = rec;
          }
        });
        refreshIssueNotes();
      }
    } catch {
      /* ignore: local state already saved */
    }
  }

  function collectIssueState() {
    const src = window.__issueRecords || {};
    const out = {};
    Object.entries(src).forEach(([rowId, raw]) => {
      const rec = normalizeIssueRecord(raw);
      if (!rec) return;
      const row = {
        status: rec.status,
        text: rec.text,
        updatedAt: rec.updatedAt,
      };
      if (rec.status === "abnormal" && rec.severity) row.severity = rec.severity;
      const result = formatIssueResultForSubmit(rec);
      if (result) row.result = result;
      out[rowId] = row;
    });
    return out;
  }

  function getRequiredSlots() {
    const slots = new Set();
    const rows = visibleRows();
    rows.forEach((row) => {
      const btns = Array.isArray(row.buttons) ? row.buttons : [];
      btns.forEach((btn) => {
        const slot = String((btn && btn.slot) || "").trim();
        if (slot) slots.add(slot);
      });
    });
    return Array.from(slots);
  }

  function hasTaskProgress() {
    const uploads = collectUploadState();
    const issues = collectIssueState();
    const hasUpload = Object.keys(uploads).length > 0;
    const hasIssue = Object.values(issues).some((v) => isIssueComplete(v));
    return hasUpload || hasIssue;
  }

  function getIncompleteSlots() {
    const required = getRequiredSlots();
    if (!required.length) return [];
    const uploads = collectUploadState();
    return required.filter((slot) => !uploads[slot] || !uploads[slot].url);
  }

  function isSubmitReady() {
    return getIncompleteSlots().length === 0;
  }

  function getIncompleteInspectionRows() {
    const store = window.__issueRecords || {};
    return visibleRows().filter((row) => !isIssueComplete(store[row.id]));
  }

  function focusFirstIncompleteInspection() {
    const first = getIncompleteInspectionRows()[0];
    if (!first) return;
    document.querySelectorAll("tr.is-flash").forEach((n) => n.classList.remove("is-flash"));
    const selector = `[data-row-id="${typeof CSS !== "undefined" && CSS.escape ? CSS.escape(first.id) : String(first.id).replace(/"/g, '\\"')}"]`;
    const el = document.querySelector(selector);
    if (!el) return;
    el.classList.add("is-flash");
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    window.setTimeout(() => el.classList.remove("is-flash"), 1200);
  }

  function syncIssueDetailVisibility() {
    const statusEl = document.getElementById("issue-status");
    const textEl = document.getElementById("issue-text");
    const severityWrap = document.getElementById("issue-severity-wrap");
    const severityEl = document.getElementById("issue-severity");
    if (!statusEl || !textEl) return;
    const status = String(statusEl.value || "").trim();
    const needDetail = status === "abnormal" || status === "undetectable";
    const isAbnormal = status === "abnormal";
    textEl.hidden = !needDetail;
    if (severityWrap) severityWrap.hidden = !isAbnormal;
    const t = i18n[lang];
    if (status === "undetectable") textEl.setAttribute("placeholder", t.issuePlaceholderUndetectable);
    else if (status === "abnormal") textEl.setAttribute("placeholder", t.issuePlaceholderAbnormal);
    else textEl.setAttribute("placeholder", t.issuePlaceholder);
    if (!needDetail) textEl.value = "";
    if (!isAbnormal && severityEl) severityEl.value = "";
  }

  function readTaskStatusStore() {
    try {
      const raw = localStorage.getItem(TASK_STATUS_KEY);
      if (!raw) return {};
      const data = JSON.parse(raw);
      return data && typeof data === "object" ? data : {};
    } catch (_e) {
      return {};
    }
  }

  function writeTaskStatusStore(next) {
    try {
      localStorage.setItem(TASK_STATUS_KEY, JSON.stringify(next));
    } catch (_e) {
      // ignore quota/storage failures
    }
  }

  function getCurrentEmployeeId() {
    const inputValue = String(document.getElementById("f-employee-id")?.value || "").trim();
    if (inputValue) return inputValue;
    const auth = window.ButlerAuth;
    const user = auth?.getUser?.();
    return String(user?.employeeId || "").trim();
  }

  async function fetchTaskStatusFromServer() {
    const employeeId = getCurrentEmployeeId();
    if (!employeeId) return;
    try {
      const q = new URLSearchParams({ employeeId });
      const res = await fetch(`${TASK_STATUS_API}?${q.toString()}`);
      const data = await res.json();
      if (!res.ok || !data.ok || !data.statuses || typeof data.statuses !== "object") return;
      writeTaskStatusStore(data.statuses);
    } catch (_e) {
      // keep local fallback
    }
  }

  async function setCurrentTaskStatus(status) {
    const maint = getMaintType();
    const store = readTaskStatusStore();
    store[maint] = {
      status,
      updatedAt: new Date().toISOString(),
    };
    writeTaskStatusStore(store);
    const employeeId = getCurrentEmployeeId();
    if (!employeeId) return;
    try {
      await fetch(TASK_STATUS_API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ employeeId, maint, status }),
      });
    } catch (_e) {
      // keep local fallback
    }
  }

  function updateSubmitButtonState() {
    const btn = document.getElementById("btn-submit");
    if (!btn) return;
    const t = i18n[lang];
    const missingResults = getIncompleteInspectionRows().length;
    const missingPhotos = getIncompleteSlots().length;
    btn.disabled = false;
    if (missingResults) {
      btn.title = t.submitNeedAllResults;
      return;
    }
    if (!missingPhotos) {
      btn.title = t.submitReady;
      return;
    }
    btn.title = `${t.submitPendingPrefix}${missingPhotos}`;
  }

  document.getElementById("tl-lang")?.addEventListener("click", () => {
    lang = lang === "zh" ? "en" : "zh";
    applyLang();
  });

  document.getElementById("dlg-close")?.addEventListener("click", () => {
    document.getElementById("dlg-schematic")?.close();
  });
  document.getElementById("issue-cancel")?.addEventListener("click", () => {
    document.getElementById("dlg-issue")?.close();
  });
  document.getElementById("issue-status")?.addEventListener("change", syncIssueDetailVisibility);
  document.getElementById("issue-save")?.addEventListener("click", () => {
    const statusEl = document.getElementById("issue-status");
    const textEl = document.getElementById("issue-text");
    const severityEl = document.getElementById("issue-severity");
    if (!statusEl || !textEl || !activeIssueRowId) return;
    const status = String(statusEl.value || "").trim();
    const content = textEl.value.trim();
    const severity = normalizeAbnormalSeverity(severityEl && severityEl.value);
    if (!status) {
      toast(i18n[lang].issueNeedStatus);
      return;
    }
    if (status === "abnormal" && !severity) {
      toast(i18n[lang].issueNeedSeverity);
      return;
    }
    if ((status === "abnormal" || status === "undetectable") && !content) {
      toast(i18n[lang].issueNeedDetail);
      return;
    }
    window.__issueRecords = window.__issueRecords || {};
    const row = {
      status,
      text: status === "ok" || status === "no_equipment" ? "" : content,
      updatedAt: new Date().toISOString(),
    };
    if (status === "abnormal" && severity) row.severity = severity;
    window.__issueRecords[activeIssueRowId] = row;
    toast(i18n[lang].issueSaved);
    refreshIssueNotes();
    document.getElementById("dlg-issue")?.close();
    updateSubmitButtonState();
    void syncIssueDraftToServer();
  });
  document.getElementById("dlg-zoom-in")?.addEventListener("click", () => {
    setSchematicZoom(schematicZoom + SCHEMATIC_ZOOM_STEP);
  });
  document.getElementById("dlg-zoom-out")?.addEventListener("click", () => {
    setSchematicZoom(schematicZoom - SCHEMATIC_ZOOM_STEP);
  });
  document.getElementById("dlg-zoom-reset")?.addEventListener("click", () => {
    resetSchematicZoom();
  });
  document
  .querySelector("#dlg-schematic .tl-modal__fig img")
  ?.addEventListener("dblclick", (e) => {
    const fig = document.querySelector("#dlg-schematic .tl-modal__fig");
    if (!fig) return;

    const rect = fig.getBoundingClientRect();

    // 转换为 fig 内坐标体系
    const anchorPoint = {
      clientX: rect.left + (e.clientX - rect.left),
      clientY: rect.top + (e.clientY - rect.top),
    };

    const nextZoom = schematicZoom === 1 ? 2 : 1;

    if (nextZoom === 1) {
      resetSchematicZoom();
    } else {
      setSchematicZoom(nextZoom, anchorPoint);
    }
  });

  window.__uploadRecords = window.__uploadRecords || {};
  window.__issueRecords = window.__issueRecords || {};

  function openIssueDialog(rowId) {
    if (!rowId) return;
    activeIssueRowId = rowId;
    const dlg = document.getElementById("dlg-issue");
    const statusEl = document.getElementById("issue-status");
    const textEl = document.getElementById("issue-text");
    const severityEl = document.getElementById("issue-severity");
    if (!dlg || !statusEl || !textEl) return;
    const rec = normalizeIssueRecord(window.__issueRecords?.[rowId]);
    // 首次未选择时默认「检查正常」；已保存则保留原选项
    statusEl.value = rec?.status || "ok";
    if (severityEl) severityEl.value = rec?.status === "abnormal" ? rec.severity || "" : "";
    textEl.value = rec?.status === "ok" || rec?.status === "no_equipment" ? "" : (rec?.text || "");
    syncIssueDetailVisibility();
    dlg.showModal();
    statusEl.focus();
  }

  function getGeoPosition(timeoutMs) {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error("geolocation_unavailable"));
        return;
      }
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: true,
        timeout: timeoutMs,
        maximumAge: 0,
      });
    });
  }

  function isGeoCacheFresh() {
    if (!lastClientGeo || !lastClientGeo.fetchedAt) return false;
    return Date.now() - lastClientGeo.fetchedAt < 2 * 60 * 1000;
  }

  function readCachedGeoResult(capturedAt) {
    if (!isGeoCacheFresh()) return null;
    return {
      capturedAt,
      location: {
        latitude: lastClientGeo.location.latitude,
        longitude: lastClientGeo.location.longitude,
        accuracy:
          typeof lastClientGeo.location.accuracy === "number"
            ? lastClientGeo.location.accuracy
            : null,
      },
      reason: "",
    };
  }

  function getLocationFailMessage(reason) {
    const t = i18n[lang];
    if (reason === "insecure_context") return t.locationNeedHttps;
    if (reason === "permission_denied") return t.locationDenied;
    if (reason === "timeout") return t.locationTimeout;
    return t.locationFailed;
  }

  async function primeClientLocation() {
    if (!window.isSecureContext || !navigator.geolocation) return;
    try {
      const pos = await getGeoPosition(4500);
      const lat = Number(pos?.coords?.latitude);
      const lng = Number(pos?.coords?.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
      lastClientGeo = {
        location: {
          latitude: Number(lat.toFixed(6)),
          longitude: Number(lng.toFixed(6)),
          accuracy: Number.isFinite(pos?.coords?.accuracy)
            ? Number(pos.coords.accuracy.toFixed(1))
            : null,
        },
        fetchedAt: Date.now(),
      };
    } catch (_e) {
      // 预取失败不阻断上传流程
    }
  }

  async function collectClientCaptureMeta() {
    const capturedAt = new Date().toISOString();
    const cached = readCachedGeoResult(capturedAt);
    if (cached) return cached;

    const result = { capturedAt, location: null, reason: "" };

    // iOS/Chrome 在拍照上传时可能不带 EXIF GPS，这里尽量使用浏览器定位兜底
    if (!window.isSecureContext) {
      result.reason = "insecure_context";
      return result;
    }
    if (!navigator.geolocation) {
      result.reason = "geo_unavailable";
      return result;
    }
    try {
      const pos = await getGeoPosition(5500);
      const lat = Number(pos?.coords?.latitude);
      const lng = Number(pos?.coords?.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return result;
      result.location = {
        latitude: Number(lat.toFixed(6)),
        longitude: Number(lng.toFixed(6)),
        accuracy: Number.isFinite(pos?.coords?.accuracy)
          ? Number(pos.coords.accuracy.toFixed(1))
          : null,
      };
      lastClientGeo = {
        location: result.location,
        fetchedAt: Date.now(),
      };
      return result;
    } catch (_e) {
      if (_e && typeof _e.code === "number") {
        if (_e.code === 1) result.reason = "permission_denied";
        else if (_e.code === 3) result.reason = "timeout";
        else result.reason = "geo_failed";
      } else {
        result.reason = "geo_failed";
      }
      return result;
    }
  }

  async function uploadForSlot(slotId, file, displayName) {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("slotId", slotId);
    fd.append("clientDisplayName", String(displayName || "").trim());
    // 定位后台执行：不阻塞上传，不给用户感知
    const capturedAt = new Date().toISOString();
    const cached = readCachedGeoResult(capturedAt);
    const clientMeta = cached || { capturedAt, location: null };
    if (!cached) {
      collectClientCaptureMeta().catch(() => {});
    }
    fd.append("clientCapturedAt", clientMeta.capturedAt);
    if (clientMeta.location) {
      fd.append("clientLatitude", String(clientMeta.location.latitude));
      fd.append("clientLongitude", String(clientMeta.location.longitude));
      if (clientMeta.location.accuracy != null) {
        fd.append("clientLocationAccuracy", String(clientMeta.location.accuracy));
      }
    }
    const res = await fetch("/api/upload", { method: "POST", body: fd });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || "upload");
    return data;
  }

  function formatCaptureTime(value) {
    const text = String(value || "").trim();
    if (!text) return "未获取";
    const dt = new Date(text);
    if (Number.isNaN(dt.getTime())) return text;
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, "0");
    const d = String(dt.getDate()).padStart(2, "0");
    const hh = String(dt.getHours()).padStart(2, "0");
    const mm = String(dt.getMinutes()).padStart(2, "0");
    const ss = String(dt.getSeconds()).padStart(2, "0");
    return `${y}-${m}-${d} ${hh}:${mm}:${ss}`;
  }

  function buildCaptureMetaHtml(data) {
    const timeValue = formatCaptureTime(data?.capture?.capturedAt || data?.uploadedAt || "");
    const loc = data?.capture?.location || {};
    let locValue = "未获取";
    if (loc.address) {
      locValue = loc.address;
    } else if (loc.province || loc.city || loc.district) {
      locValue = [loc.province, loc.city, loc.district].filter(Boolean).join(" ");
    } else if (loc.latitude != null && loc.longitude != null) {
      locValue = `${loc.latitude}, ${loc.longitude}`;
    }
    const nameValue = data?.displayName || data?.originalname || "未获取";
    return [
      `<span class="tl-thumb__meta-title">${escapeHtml(nameValue)}</span>`,
      `<span class="tl-thumb__meta-line">拍摄时间：${escapeHtml(timeValue)}</span>`,
      `<span class="tl-thumb__meta-line">拍摄地点：${escapeHtml(locValue)}</span>`,
    ].join("");
  }

  function bindSlot(slotRoot) {
    const slotId = slotRoot.getAttribute("data-slot");
    if (!slotId) return;
    const input = slotRoot.querySelector(".tl-file");
    const label = slotRoot.querySelector(".tl-upload-btn");
    const slotLabel = (label?.textContent || "").trim();
    const preview = slotRoot.querySelector(".tl-thumb");
    const img = preview?.querySelector("img");
    const meta = preview?.querySelector(".tl-thumb__meta");
    if (!input || !label || !preview || !img) return;

    label.addEventListener("click", () => {
      primeClientLocation();
    });

    input.addEventListener("change", async () => {
      const file = input.files && input.files[0];
      if (!file) return;
      try {
        const data = await uploadForSlot(slotId, file, slotLabel);
        window.__uploadRecords[slotId] = {
          url: data.url,
          uploadedAt: data.uploadedAt,
          originalname: data.displayName || slotLabel || data.originalname,
          displayName: data.displayName || slotLabel || data.originalname,
        };
        img.src = data.url;
        img.alt = file.name;
        if (meta) meta.innerHTML = buildCaptureMetaHtml(data);
        label.classList.add("is-hidden");
        preview.hidden = false;
        preview.classList.add("is-visible");
        updateSubmitButtonState();
      } catch (e) {
        toast(i18n[lang].uploadFail);
        input.value = "";
      }
    });
  }

  document.getElementById("btn-save")?.addEventListener("click", async () => {
    const draft = {
      basicInfo: collectBasicInfo(),
      uploads: collectUploadState(),
      issues: collectIssueState(),
      savedAt: new Date().toISOString(),
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
      if (hasTaskProgress()) {
        await setCurrentTaskStatus("doing");
        toast(i18n[lang].savedToDoing);
      } else {
        toast(i18n[lang].saved);
      }
    } catch (e) {
      toast("Save failed");
    }
  });

  document.getElementById("btn-submit")?.addEventListener("click", async () => {
    if (!validateMileageForSubmit()) return;
    if (getIncompleteInspectionRows().length) {
      toast(i18n[lang].submitNeedAllResults);
      focusFirstIncompleteInspection();
      updateSubmitButtonState();
      return;
    }
    if (!isSubmitReady()) {
      const ok = window.confirm(
        lang === "zh"
          ? "仍有必填照片未上传。确认继续提交？"
          : "Some required photos are still missing. Submit anyway?"
      );
      if (!ok) {
        updateSubmitButtonState();
        return;
      }
    }
    const body = {
      basicInfo: collectBasicInfo(),
      uploads: collectUploadState(),
      issues: collectIssueState(),
    };
    try {
      const res = await fetch("/api/task-submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error("submit");
      await setCurrentTaskStatus("done");
      toast(i18n[lang].submitted);
      updateSubmitButtonState();
    } catch (e) {
      toast("Submit failed");
    }
  });

  function readQuery() {
    const q = new URLSearchParams(window.location.search);
    const m = q.get("maint");
    const hidden = document.getElementById("f-maint-type");
    if (!hidden) return;
    if (m === "c1c3") hidden.value = "c1c3";
    else if (m === "c4c6" || m === "c4-c6" || !m) hidden.value = "c4c6";
  }

  function applyAuthProfile() {
    const auth = window.ButlerAuth;
    if (!auth) return false;
    const user = auth.requireAuth({ redirectTo: "/login.html" });
    if (!user) return false;
    if (auth.enforcePageAccess && !auth.enforcePageAccess(user)) return false;
    const employeeInput = document.getElementById("f-employee-id");
    if (employeeInput) employeeInput.value = user.employeeId || "";
    return true;
  }

  async function boot() {
    if (!applyAuthProfile()) return;
    await fetchTaskStatusFromServer();
    readQuery();
    try {
      const res = await fetch(DATA_URL);
      const data = await res.json();
      guidanceDoc = data && data.templates ? data : null;
      refreshGuidanceRowsFromDoc();
    } catch (e) {
      guidanceDoc = null;
      guidanceRows = [];
      toast("Load failed");
    }
    updateSchematicZoomUI();
    bindSchematicPinch();
    applyLang();
    bindMileageInput();
    updateSubmitButtonState();
  }

  boot();
})();
