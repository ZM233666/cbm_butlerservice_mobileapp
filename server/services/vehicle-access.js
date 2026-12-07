const { isManagerRole } = require("./django-auth");

/**
 * 车辆档案只读资格。
 * 只接受 Django 明确角色归一后的 fse、外包或经理。
 * 空角色不能转发。Django 仍用调用者自己的 JWT 做接口权限。
 */
function canReadVehicleArchive(user) {
  if (!user || typeof user !== "object") return false;
  const employeeId = String(user.employeeId || "").trim();
  const role = String(user.role || "").trim().toLowerCase();
  if (!employeeId || !role) return false;
  return role === "fse" || role === "externalcontractor" || isManagerRole(role);
}

module.exports = { canReadVehicleArchive };
