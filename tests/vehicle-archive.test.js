const test = require("node:test");
const assert = require("node:assert/strict");
const { canReadVehicleArchive } = require("../server/services/vehicle-access");

let CACHE_VERSION;
let matchUniqueConfiguration;
let equipmentForSubmit;
let decideDraftRestore;
let snapshotOf;
let mileageInputFromTask;
let referenceMileage;
let mileageReadyToSubmit;
let fillReferenceEquipment;
let applyOverhaulDates;
let overhaulDatesByRow;
let priorEquipmentByRow;
let applyPriorIdentity;
let sameRecordEquipment;

test.before(async () => {
  const archive = await import("../frontend/src/utils/vehicleArchive.js");
  CACHE_VERSION = archive.CACHE_VERSION;
  matchUniqueConfiguration = archive.matchUniqueConfiguration;
  equipmentForSubmit = archive.equipmentForSubmit;
  decideDraftRestore = archive.decideDraftRestore;
  snapshotOf = archive.snapshotOf;
  mileageInputFromTask = archive.mileageInputFromTask;
  referenceMileage = archive.referenceMileage;
  mileageReadyToSubmit = archive.mileageReadyToSubmit;
  fillReferenceEquipment = archive.fillReferenceEquipment;
  applyOverhaulDates = archive.applyOverhaulDates;
  overhaulDatesByRow = archive.overhaulDatesByRow;
  priorEquipmentByRow = archive.priorEquipmentByRow;
  applyPriorIdentity = archive.applyPriorIdentity;
  sameRecordEquipment = archive.sameRecordEquipment;
});

test("unique configuration can prefill and EBV stays ambiguous", () => {
  const configs = [
    { equipment_type: "IPM", pn: "PN-1", sn: "SN-1", is_current: true },
    { equipment_type: "EBVA", pn: "A", sn: "SA", is_current: true },
    { equipment_type: "EBVB", pn: "B", sn: "SB", is_current: true },
  ];
  const unique = matchUniqueConfiguration("IPM基础信息检查", configs);
  assert.equal(unique.kind, "unique");
  assert.equal(unique.pn, "PN-1");
  assert.equal(unique.sn, "SN-1");
  assert.equal(matchUniqueConfiguration("EBV基础信息检查", configs).kind, "ambiguous");
  assert.equal(matchUniqueConfiguration("EBVA铭牌", configs).kind, "unique");
  assert.equal(matchUniqueConfiguration("没有设备名", configs).kind, "none");
});

test("unconfirmed reference numbers are omitted from submit", () => {
  const records = {
    r1: { materialNumber: "PN", serialNumber: "SN", overhaulOrManufactureDate: "2024-01-02" },
    r2: { materialNumber: "KEEP", serialNumber: "YES" },
  };
  assert.deepEqual(equipmentForSubmit(records, ["r1"]), {
    r2: { materialNumber: "KEEP", serialNumber: "YES" },
  });
});

test("draft restore keeps baseline and refuses silent legacy merge", () => {
  const server = snapshotOf({
    mileageKm: "10",
    equipment: { r1: { materialNumber: "A" } },
    issues: {},
    uploads: {},
  });
  const same = decideDraftRestore(
    {
      version: CACHE_VERSION,
      trainNo: "HXD3D0388",
      baseline: server,
      mileageKm: "11",
      equipmentRecords: { r1: { materialNumber: "A" } },
    },
    server,
    "HXD3D0388",
  );
  assert.equal(same.action, "restore");
  assert.equal(same.local.mileageKm, "11");

  const changed = decideDraftRestore(
    {
      version: CACHE_VERSION,
      trainNo: "HXD3D0388",
      baseline: server,
      mileageKm: "11",
      equipmentRecords: {},
    },
    snapshotOf({ mileageKm: "99", equipment: {}, issues: {}, uploads: {} }),
    "HXD3D0388",
  );
  assert.equal(changed.action, "ask-conflict");

  const legacy = decideDraftRestore(
    { mileageKm: "11", equipmentRecords: { r1: { materialNumber: "OLD" } } },
    server,
    "HXD3D0388",
  );
  assert.equal(legacy.action, "ask-legacy");
});

test("vehicle read requires a resolved task role and does not accept a bare token", () => {
  assert.equal(canReadVehicleArchive(null), false);
  assert.equal(canReadVehicleArchive({ employeeId: "1001" }), false);
  assert.equal(canReadVehicleArchive({ role: "fse" }), false);
  assert.equal(canReadVehicleArchive({ employeeId: "1001", role: "fse" }), true);
  assert.equal(canReadVehicleArchive({ employeeId: "1001", role: "manager" }), true);
  assert.equal(canReadVehicleArchive({ employeeId: "1001", role: "guest" }), false);
});

test("one EBV position fills, two stay ambiguous, saved identity stays", () => {
  const onlyA = [
    { equipment_type: "EBVA", pn: "OBS", sn: "OBS", is_current: true, source: "excel_import" },
    { equipment_type: "IPM", pn: "NEW", sn: "NS", is_current: true, source: "excel_import" },
  ];
  const ebv = matchUniqueConfiguration("EBV基础信息检查或输入", onlyA);
  assert.equal(ebv.kind, "unique");
  assert.equal(ebv.pn, "OBS");
  const both = onlyA.concat({ equipment_type: "EBVB", pn: "B", sn: "SB", is_current: true, source: "inspection" });
  assert.equal(matchUniqueConfiguration("EBV基础信息检查或输入", both).kind, "ambiguous");
  const configs = onlyA;
  const filled = fillReferenceEquipment(
    { saved: { materialNumber: "FIELD", serialNumber: "KEEP" }, ref: { materialNumber: "OLD", serialNumber: "OS" } },
    ["ref"],
    [
      { id: "saved", text: "IPM基础信息检查", needsEquipment: true },
      { id: "ref", text: "IPM基础信息检查", needsEquipment: true },
    ],
    configs,
  );
  assert.equal(filled.equipment.saved.materialNumber, "FIELD");
  assert.equal(filled.equipment.ref.materialNumber, "NEW");
  assert.equal(equipmentForSubmit(filled.equipment, filled.referenceRowIds).ref, undefined);
});

test("previous inspection date fills an empty row and does not replace a saved date", () => {
  const dates = overhaulDatesByRow([
    { equipment: { items: [{ row_id: "11.1", overhaul_or_manufacture_date: "2026-12-01" }, { row_id: "2.1", overhaul_or_manufacture_date: "2026-11-02" }] } },
  ]);
  const applied = applyOverhaulDates(
    { "2.1": { materialNumber: "KEEP", overhaulOrManufactureDate: "2026-01-01" } },
    [],
    dates,
  );
  assert.equal(applied.equipment["11.1"].overhaulOrManufactureDate, "2026-12-01");
  assert.equal(applied.equipment["2.1"].overhaulOrManufactureDate, "2026-01-01");
  assert.equal(applied.referenceRowIds.includes("11.1"), true);
  assert.equal(applied.referenceRowIds.includes("2.1"), false);
});

test("same inspection record is used whole and a different template is ignored", () => {
  const context = {
    packId: "brake-v1",
    templateKey: "6Axle+C4C5C6",
    rows: [{ id: "6axle-c4c5c6-2-1", text: "EBVA基础信息检查或输入" }],
  };
  const selected = sameRecordEquipment(
    [
      {
        row_id: "6axle-c4c5c6-2-1",
        pack_id: "brake-v1",
        template_key: "6Axle+C4C5C6",
        position_code: "EBVA",
        equipment_type: "EBVA",
        material_number: "NEW-PN",
        serial_number: "NEW-SN",
        overhaul_or_manufacture_date: "",
      },
      {
        row_id: "8axle-c4c5c6-2-1",
        pack_id: "brake-v1",
        template_key: "8Axle+C4C5C6",
        position_code: "EBVA",
        equipment_type: "EBVA",
        material_number: "OTHER-PN",
        serial_number: "OTHER-SN",
        overhaul_or_manufacture_date: "2026-12-01",
      },
    ],
    context,
  );
  assert.equal(selected["6axle-c4c5c6-2-1"].materialNumber, "NEW-PN");
  assert.equal(selected["6axle-c4c5c6-2-1"].serialNumber, "NEW-SN");
  assert.equal(selected["6axle-c4c5c6-2-1"].overhaulOrManufactureDate, undefined);
  assert.equal(sameRecordEquipment([], { packId: "brake-v1", templateKey: "6Axle+C4C5C6", rows: [{ id: "x", text: "EBV基础信息" }] }).x, undefined);
});

test("prefilled last mileage needs confirmation and ignores the vehicle cache", () => {
  assert.equal(mileageInputFromTask(1864320), "1864320");
  assert.equal(mileageInputFromTask(null), "");
  const latest = referenceMileage({ task_no: "MT-1", mileage_km: 1864320, completed_at: "2026-12-08T16:43:36" });
  assert.equal(latest.kind, "value");
  assert.equal(latest.taskNo, "MT-1");
  assert.equal(mileageReadyToSubmit("1864320", latest.value, false).reason, "needs_confirm");
  assert.equal(mileageReadyToSubmit("1864320", latest.value, true).ok, true);
  assert.equal(mileageReadyToSubmit("99", latest.value, false).ok, true);
  assert.equal(referenceMileage({ task_no: "MT-2", mileage_km: null, completed_at: "2026-12-01T00:00:00" }).kind, "missing");
  assert.equal(referenceMileage(null).kind, "none");
});
