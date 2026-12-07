const test = require("node:test");
const assert = require("node:assert/strict");
const { canReadVehicleArchive } = require("../server/services/vehicle-access");

let CACHE_VERSION;
let matchUniqueConfiguration;
let equipmentForSubmit;
let decideDraftRestore;
let snapshotOf;

test.before(async () => {
  const archive = await import("../frontend/src/utils/vehicleArchive.js");
  CACHE_VERSION = archive.CACHE_VERSION;
  matchUniqueConfiguration = archive.matchUniqueConfiguration;
  equipmentForSubmit = archive.equipmentForSubmit;
  decideDraftRestore = archive.decideDraftRestore;
  snapshotOf = archive.snapshotOf;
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
    r1: { overhaulOrManufactureDate: "2024-01-02" },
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
