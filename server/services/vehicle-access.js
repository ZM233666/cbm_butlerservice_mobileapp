/**
 * 车辆档案只读资格。
 * 与创建、派发、执行任务使用同一套已解析登录身份（fse / manager）。
 * 不把缺少工号或角色的 JWT 当成业务用户，也不替换成服务账号。
 * Django 仍用调用者自己的 JWT 做接口权限；这里不跳过上游。
 */
function canReadVehicleArchive(user) {
  if (!user || typeof user !== "object") return false;
  const employeeId = String(user.employeeId || "").trim();
  const role = String(user.role || "").trim().toLowerCase();
  if (!employeeId) return false;
  return role === "fse" || role === "manager";
}

module.exports = { canReadVehicleArchive };
