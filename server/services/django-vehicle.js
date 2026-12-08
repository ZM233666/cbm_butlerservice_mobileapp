/**
 * 车辆档案只读转发。不提供写入。
 */
const { fetchDjangoEnvelope } = require("./django-task");

function vehicleQuery(params) {
  const source = params && typeof params === "object" ? params : {};
  const qs = new URLSearchParams();
  const trainNo = String(source.trainNo || source.train_no || "").trim();
  const queryText = String(source.trainNoQuery || source.train_no_q || "").trim();
  const prefix = String(source.trainNoPrefix || source.train_no_prefix || "").trim();
  if (trainNo) qs.set("train_no", trainNo);
  else if (queryText) qs.set("train_no_q", queryText);
  else if (prefix) qs.set("train_no_prefix", prefix);
  const page = String(source.page || "").trim();
  const limit = String(source.limit || "").trim();
  if (page) qs.set("page", page);
  if (limit) qs.set("limit", limit);
  const text = qs.toString();
  return text ? `?${text}` : "";
}

async function fetchVehicleListFromDb(params, token) {
  const payload = await fetchDjangoEnvelope(`/api/business/vehicle/vehicles/${vehicleQuery(params)}`, { token });
  return {
    page: payload.page,
    limit: payload.limit,
    total: payload.total,
    rows: Array.isArray(payload.data) ? payload.data : [],
  };
}

async function fetchVehicleDetailFromDb(trainNo, token) {
  const id = String(trainNo || "").trim();
  if (!id) {
    const err = new Error("train_no_required");
    err.status = 400;
    throw err;
  }
  return fetchDjangoEnvelope(`/api/business/vehicle/vehicles/${encodeURIComponent(id)}/`, { token }).then(
    (payload) => payload.data,
  );
}

async function fetchVehicleConfigurationsFromDb(trainNo, token) {
  const id = String(trainNo || "").trim();
  if (!id) {
    const err = new Error("train_no_required");
    err.status = 400;
    throw err;
  }
  const payload = await fetchDjangoEnvelope(
    `/api/business/vehicle/vehicles/${encodeURIComponent(id)}/configurations/`,
    { token },
  );
  return Array.isArray(payload.data) ? payload.data : [];
}

async function fetchVehicleInspectionsFromDb(trainNo, params, token) {
  const id = String(trainNo || "").trim();
  if (!id) {
    const err = new Error("train_no_required");
    err.status = 400;
    throw err;
  }
  const source = params && typeof params === "object" ? params : {};
  const qs = new URLSearchParams();
  const group = String(source.group || "unknown").trim();
  if (group) qs.set("group", group);
  if (source.page) qs.set("page", String(source.page));
  if (source.limit) qs.set("limit", String(source.limit));
  const payload = await fetchDjangoEnvelope(
    `/api/business/vehicle/vehicles/${encodeURIComponent(id)}/inspections/?${qs.toString()}`,
    { token },
  );
  return {
    page: payload.page,
    limit: payload.limit,
    total: payload.total,
    group: payload.group || group,
    orderingNote: payload.ordering_note || "",
    rows: Array.isArray(payload.data) ? payload.data : [],
  };
}

async function fetchVehicleInspectionDetailFromDb(trainNo, taskId, token) {
  const id = String(trainNo || "").trim();
  const task = String(taskId || "").trim();
  if (!id || !task) {
    const err = new Error("train_no_required");
    err.status = 400;
    throw err;
  }
  const payload = await fetchDjangoEnvelope(
    `/api/business/vehicle/vehicles/${encodeURIComponent(id)}/inspections/${encodeURIComponent(task)}/`,
    { token },
  );
  return payload.data;
}

module.exports = {
  fetchVehicleListFromDb,
  fetchVehicleDetailFromDb,
  fetchVehicleConfigurationsFromDb,
  fetchVehicleInspectionsFromDb,
  fetchVehicleInspectionDetailFromDb,
};
