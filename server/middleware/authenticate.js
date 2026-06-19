const { getDb, get } = require("../db");

async function authenticate(request, reply) {
  const auth = request.headers.authorization;
  if (!auth || !auth.startsWith("Bearer ")) {
    reply.code(401).send({ error: "未登录" });
    return null;
  }
  const token = auth.slice(7);
  try {
    const decoded = Buffer.from(token, "base64").toString("utf-8");
    const [idStr] = decoded.split(":");
    const id = parseInt(idStr, 10);
    if (isNaN(id)) throw new Error("invalid id");
    await getDb();
    const user = get("SELECT id, username, name, role FROM users WHERE id = ?", [id]);
    if (!user) {
      reply.code(401).send({ error: "用户不存在" });
      return null;
    }
    request.user = user;
    return user;
  } catch {
    reply.code(401).send({ error: "令牌无效" });
    return null;
  }
}

function requireRole(allowedRoles) {
  return async (request, reply) => {
    const user = await authenticate(request, reply);
    if (!user) return;
    if (!allowedRoles.includes(user.role)) {
      reply.code(403).send({ error: `权限不足，需要：${allowedRoles.join(" / ")}` });
    }
  };
}

module.exports = { authenticate, requireRole };
