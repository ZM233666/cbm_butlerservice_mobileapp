/** 车辆档案预填与作业草稿。纯函数，供页面和隔离测试共用。 */

const EQUIPMENT_TYPES = [
  "RIM/E-Box",
  "LCDMA",
  "LCDMB",
  "16CP",
  "20CP",
  "13CP",
  "BPCP",
  "ERCP",
  "DBTV",
  "BCCP",
  "PSJB",
  "EBVA",
  "EBVB",
  "IPM",
  "BCM",
];

const CACHE_VERSION = 1;

function text(value) {
  return String(value || "").trim();
}

function upper(value) {
  return text(value).toUpperCase();
}

const EQUIPMENT_FAMILIES = [
  { name: "EBV", members: ["EBVA", "EBVB"] },
  { name: "LCDM", members: ["LCDMA", "LCDMB"] },
];

function currentRows(configs, types) {
  const allowed = new Set(types);
  return (Array.isArray(configs) ? configs : []).filter((row) => {
    if (!allowed.has(text(row && row.equipment_type))) return false;
    return !(row && row.is_current === false);
  });
}

function uniqueFromRows(rows, equipmentType) {
  if (rows.length !== 1) return { kind: rows.length ? "ambiguous" : "none" };
  const pn = text(rows[0].pn);
  const sn = text(rows[0].sn);
  if (!pn && !sn) return { kind: "none" };
  return { kind: "unique", equipmentType: equipmentType || text(rows[0].equipment_type), pn, sn };
}

function matchUniqueConfiguration(rowText, configs) {
  const source = upper(rowText);
  const found = EQUIPMENT_TYPES.filter((type) => source.includes(type.toUpperCase()));
  if (found.length > 1) return { kind: "ambiguous" };
  if (found.length === 1) return uniqueFromRows(currentRows(configs, found), found[0]);
  for (const family of EQUIPMENT_FAMILIES) {
    if (!source.includes(family.name)) continue;
    return uniqueFromRows(currentRows(configs, family.members), "");
  }
  return { kind: "none" };
}

function mileageInputFromTask(taskMileageKm) {
  if (taskMileageKm == null || taskMileageKm === "") return "";
  const value = Number(taskMileageKm);
  if (!Number.isFinite(value) || value < 0) return "";
  return String(Math.trunc(value));
}

function referenceMileage(latest) {
  if (!latest || typeof latest !== "object") return { kind: "none" };
  const taskNo = text(latest.task_no);
  const completedAt = text(latest.completed_at);
  const value = mileageInputFromTask(latest.mileage_km);
  if (!value) return { kind: "missing", taskNo, completedAt };
  return { kind: "value", value, taskNo, completedAt };
}

function mileageReadyToSubmit(input, referenceValue, confirmed) {
  const current = mileageInputFromTask(input);
  if (!current) return { ok: false, reason: "empty" };
  const reference = mileageInputFromTask(referenceValue);
  if (reference && current === reference && !confirmed) return { ok: false, reason: "needs_confirm" };
  return { ok: true, value: current };
}

function overhaulDatesByRow(subtasks) {
  const out = {};
  (Array.isArray(subtasks) ? subtasks : []).forEach((sub) => {
    const items = sub && sub.equipment && Array.isArray(sub.equipment.items) ? sub.equipment.items : [];
    items.forEach((item) => {
      const rowId = text(item && item.row_id);
      const date = text(item && item.overhaul_or_manufacture_date);
      if (!rowId || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
      out[rowId] = date;
    });
  });
  return out;
}

const TYPE_POSITION = {
  BPCP: "BPCP",
  ERCP: "ERCP",
  DBTV: "DBTV",
  "16CP": "CP16",
  "20CP": "CP20",
  BCCP: "BCCP",
  "13CP": "CP13",
  PSJB: "PSJB",
  EBVA: "EBVA",
  EBVB: "EBVB",
  IPM: "IPM",
  "RIM/E-Box": "RIM_EBOX",
  BCM: "BCM",
  LCDMA: "LCDMA",
  LCDMB: "LCDMB",
};

function uniqueSlotFromText(raw) {
  const source = upper(raw);
  const hits = Object.keys(TYPE_POSITION).filter((type) => source.includes(type.toUpperCase()));
  if (hits.length !== 1) return null;
  return { equipmentType: hits[0], positionCode: TYPE_POSITION[hits[0]] };
}

function sameRecordEquipment(items, context) {
  const packId = text(context && context.packId);
  const templateKey = text(context && context.templateKey);
  const out = {};
  if (!packId || !templateKey) return out;
  (Array.isArray(context && context.rows) ? context.rows : []).forEach((row) => {
    const id = text(row && row.id);
    const slot = uniqueSlotFromText(row && row.text);
    if (!id || !slot) return;
    const matches = (Array.isArray(items) ? items : []).filter((item) => {
      return text(item && item.pack_id) === packId
        && text(item && item.template_key) === templateKey
        && text(item && item.row_id) === id
        && text(item && item.position_code) === slot.positionCode
        && upper(item && item.equipment_type) === slot.equipmentType.toUpperCase();
    });
    if (matches.length !== 1) return;
    const item = matches[0];
    const record = {};
    const materialNumber = text(item.material_number);
    const serialNumber = text(item.serial_number);
    const date = text(item.overhaul_or_manufacture_date);
    if (materialNumber) record.materialNumber = materialNumber;
    if (serialNumber) record.serialNumber = serialNumber;
    if (!materialNumber && !serialNumber) return;
    if (/^\d{4}-\d{2}-\d{2}$/.test(date)) record.overhaulOrManufactureDate = date;
    out[id] = record;
  });
  return out;
}

function priorEquipmentByRow(subtasks) {
  const out = {};
  (Array.isArray(subtasks) ? subtasks : []).forEach((sub) => {
    const items = sub && sub.equipment && Array.isArray(sub.equipment.items) ? sub.equipment.items : [];
    items.forEach((item) => {
      const rowId = text(item && item.row_id);
      if (!rowId) return;
      const row = {};
      const materialNumber = text(item && item.material_number);
      const serialNumber = text(item && item.serial_number);
      const date = text(item && item.overhaul_or_manufacture_date);
      if (materialNumber) row.materialNumber = materialNumber;
      if (serialNumber) row.serialNumber = serialNumber;
      if (/^\d{4}-\d{2}-\d{2}$/.test(date)) row.overhaulOrManufactureDate = date;
      if (Object.keys(row).length) out[rowId] = row;
    });
  });
  return out;
}

function applyPriorIdentity(equipment, referenceRowIds, priorByRow) {
  const pending = new Set((Array.isArray(referenceRowIds) ? referenceRowIds : []).map(text).filter(Boolean));
  const next = {};
  Object.entries(equipment && typeof equipment === "object" ? equipment : {}).forEach(([id, row]) => {
    if (row && typeof row === "object") next[id] = { ...row };
  });
  Object.entries(priorByRow && typeof priorByRow === "object" ? priorByRow : {}).forEach(([rowId, prior]) => {
    const id = text(rowId);
    const source = prior && typeof prior === "object" ? prior : {};
    const materialNumber = text(source.materialNumber);
    const serialNumber = text(source.serialNumber);
    if (!id || (!materialNumber && !serialNumber)) return;
    const current = next[id] || {};
    const savedIdentity = !pending.has(id) && Boolean(text(current.materialNumber) || text(current.serialNumber));
    if (savedIdentity) return;
    const filled = {};
    const date = text(source.overhaulOrManufactureDate);
    if (/^\d{4}-\d{2}-\d{2}$/.test(date)) filled.overhaulOrManufactureDate = date;
    if (materialNumber) filled.materialNumber = materialNumber;
    if (serialNumber) filled.serialNumber = serialNumber;
    next[id] = filled;
    pending.add(id);
  });
  return { equipment: next, referenceRowIds: [...pending] };
}

function applyOverhaulDates(equipment, referenceRowIds, datesByRow) {
  const pending = new Set((Array.isArray(referenceRowIds) ? referenceRowIds : []).map(text).filter(Boolean));
  const next = {};
  Object.entries(equipment && typeof equipment === "object" ? equipment : {}).forEach(([id, row]) => {
    if (row && typeof row === "object") next[id] = { ...row };
  });
  Object.entries(datesByRow && typeof datesByRow === "object" ? datesByRow : {}).forEach(([rowId, date]) => {
    const id = text(rowId);
    const value = text(date);
    if (!id || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return;
    const current = next[id] || {};
    if (text(current.overhaulOrManufactureDate)) return;
    next[id] = { ...current, overhaulOrManufactureDate: value };
    pending.add(id);
  });
  return { equipment: next, referenceRowIds: [...pending] };
}

function fillReferenceEquipment(equipment, referenceRowIds, rows, configs) {
  const pending = new Set((Array.isArray(referenceRowIds) ? referenceRowIds : []).map(text).filter(Boolean));
  const next = {};
  Object.entries(equipment && typeof equipment === "object" ? equipment : {}).forEach(([id, row]) => {
    if (row && typeof row === "object") next[id] = { ...row };
  });
  (Array.isArray(rows) ? rows : []).forEach((row) => {
    if (!row || !row.needsEquipment) return;
    const id = text(row.id);
    if (!id) return;
    const current = next[id] || {};
    const hasIdentity = Boolean(text(current.materialNumber) || text(current.serialNumber));
    if (!pending.has(id) && hasIdentity) return;
    const hit = matchUniqueConfiguration(row.text || "", configs);
    const date = text(current.overhaulOrManufactureDate);
    if (hit.kind !== "unique") {
      if (!pending.has(id)) return;
      pending.delete(id);
      if (date) next[id] = { overhaulOrManufactureDate: date };
      else delete next[id];
      return;
    }
    const filled = {};
    if (date) filled.overhaulOrManufactureDate = date;
    if (hit.pn) filled.materialNumber = hit.pn;
    if (hit.sn) filled.serialNumber = hit.sn;
    if (Object.keys(filled).length) next[id] = filled;
    else delete next[id];
    pending.add(id);
  });
  return { equipment: next, referenceRowIds: [...pending] };
}

function whitelistEquipment(raw) {
  if (!raw || typeof raw !== "object") return {};
  const out = {};
  Object.entries(raw).forEach(([rowId, item]) => {
    if (!item || typeof item !== "object") return;
    const row = {};
    const materialNumber = text(item.materialNumber);
    const serialNumber = text(item.serialNumber);
    const overhaulOrManufactureDate = text(item.overhaulOrManufactureDate);
    if (materialNumber) row.materialNumber = materialNumber;
    if (serialNumber) row.serialNumber = serialNumber;
    if (overhaulOrManufactureDate) row.overhaulOrManufactureDate = overhaulOrManufactureDate;
    if (Object.keys(row).length) out[text(rowId)] = row;
  });
  return out;
}

function whitelistIssues(raw) {
  if (!raw || typeof raw !== "object") return {};
  const out = {};
  Object.entries(raw).forEach(([rowId, item]) => {
    if (!item || typeof item !== "object") return;
    const status = text(item.status);
    const note = text(item.text);
    const severity = text(item.severity);
    if (!status && !note) return;
    const row = {};
    if (status) row.status = status;
    row.text = note;
    if (item.updatedAt) row.updatedAt = text(item.updatedAt);
    if (severity) row.severity = severity;
    out[text(rowId)] = row;
  });
  return out;
}

function whitelistUploads(raw) {
  if (!raw || typeof raw !== "object") return {};
  const out = {};
  Object.entries(raw).forEach(([slot, item]) => {
    if (!item || typeof item !== "object") return;
    const url = text(item.url);
    if (!url) return;
    const row = { url };
    if (item.capture && typeof item.capture === "object") row.capture = item.capture;
    if (text(item.displayName)) row.displayName = text(item.displayName);
    out[text(slot)] = row;
  });
  return out;
}

function stable(value) {
  return JSON.stringify(value);
}

function snapshotOf(source) {
  const raw = source && typeof source === "object" ? source : {};
  return {
    mileageKm: text(raw.mileageKm),
    equipment: whitelistEquipment(raw.equipment),
    issues: whitelistIssues(raw.issues),
    uploads: whitelistUploads(raw.uploads),
  };
}

function equipmentForSubmit(records, referenceRowIds) {
  const pending = new Set(
    (Array.isArray(referenceRowIds) ? referenceRowIds : []).map((item) => text(item)).filter(Boolean),
  );
  const out = {};
  Object.entries(whitelistEquipment(records)).forEach(([rowId, row]) => {
    if (pending.has(rowId)) return;
    out[rowId] = row;
  });
  return out;
}

function decideDraftRestore(cache, server, trainNo) {
  const currentTrain = text(trainNo);
  if (!cache || typeof cache !== "object") return { action: "server" };
  const local = {
    mileageKm: text(cache.mileageKm),
    equipment: whitelistEquipment(cache.equipmentRecords || cache.equipment),
    issues: whitelistIssues(cache.issueRecords || cache.issues),
    uploads: whitelistUploads(cache.uploadRecords || cache.uploads),
    maintType: text(cache.maintType),
    currentTaskStatus: text(cache.currentTaskStatus),
    referenceRowIds: Array.isArray(cache.referenceRowIds)
      ? cache.referenceRowIds.map((item) => text(item)).filter(Boolean)
      : [],
  };
  const hasLocal = Boolean(
    local.mileageKm || Object.keys(local.equipment).length || Object.keys(local.issues).length || Object.keys(local.uploads).length,
  );
  if (!hasLocal) return { action: "server" };
  if (cache.version !== CACHE_VERSION || !cache.baseline || typeof cache.baseline !== "object") {
    return { action: "ask-legacy", local };
  }
  if (text(cache.trainNo) !== currentTrain) return { action: "ask-conflict", local };
  const serverSnap = snapshotOf(server);
  const baseline = snapshotOf(cache.baseline);
  if (stable(baseline) !== stable(serverSnap)) return { action: "ask-conflict", local };
  return { action: "restore", local };
}

export {
  CACHE_VERSION,
  EQUIPMENT_TYPES,
  matchUniqueConfiguration,
  mileageInputFromTask,
  referenceMileage,
  mileageReadyToSubmit,
  fillReferenceEquipment,
  overhaulDatesByRow,
  priorEquipmentByRow,
  sameRecordEquipment,
  applyPriorIdentity,
  applyOverhaulDates,
  whitelistEquipment,
  whitelistIssues,
  whitelistUploads,
  snapshotOf,
  equipmentForSubmit,
  decideDraftRestore,
};
