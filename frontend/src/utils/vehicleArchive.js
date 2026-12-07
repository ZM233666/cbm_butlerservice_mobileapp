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

function matchUniqueConfiguration(rowText, configs) {
  const source = upper(rowText);
  const found = EQUIPMENT_TYPES.filter((type) => source.includes(type.toUpperCase()));
  const bareEbv = /EBV(?![AB])/.test(source);
  if (bareEbv || found.length !== 1) {
    return { kind: bareEbv || found.length > 1 ? "ambiguous" : "none" };
  }
  const equipmentType = found[0];
  const rows = (Array.isArray(configs) ? configs : []).filter(
    (row) => text(row && row.equipment_type) === equipmentType && row.is_current !== false,
  );
  if (rows.length !== 1) return { kind: rows.length ? "ambiguous" : "none" };
  const pn = text(rows[0].pn);
  const sn = text(rows[0].sn);
  if (!pn && !sn) return { kind: "none" };
  return { kind: "unique", equipmentType, pn, sn };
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
    if (!pending.has(rowId)) {
      out[rowId] = row;
      return;
    }
    if (row.overhaulOrManufactureDate) out[rowId] = { overhaulOrManufactureDate: row.overhaulOrManufactureDate };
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
  whitelistEquipment,
  whitelistIssues,
  whitelistUploads,
  snapshotOf,
  equipmentForSubmit,
  decideDraftRestore,
};
