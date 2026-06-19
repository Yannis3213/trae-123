const { getDb, get, all, run } = require("../db");

async function authRoutes(fastify) {
  fastify.post("/api/auth/login", async (request, reply) => {
    const { username, password } = request.body || {};
    if (!username || !password) {
      return reply.code(400).send({ error: "用户名和密码不能为空" });
    }
    await getDb();
    const user = get("SELECT * FROM users WHERE username = ? AND password = ?", [username, password]);
    if (!user) {
      return reply.code(401).send({ error: "用户名或密码错误" });
    }
    const token = Buffer.from(`${user.id}:${user.role}:${Date.now()}`).toString("base64");
    return {
      token,
      user: { id: user.id, username: user.username, name: user.name, role: user.role },
    };
  });

  fastify.get("/api/auth/me", async (request, reply) => {
    const auth = request.headers.authorization;
    if (!auth || !auth.startsWith("Bearer ")) {
      return reply.code(401).send({ error: "未登录" });
    }
    const token = auth.slice(7);
    try {
      const decoded = Buffer.from(token, "base64").toString("utf-8");
      const [idStr] = decoded.split(":");
      const id = parseInt(idStr, 10);
      await getDb();
      const user = get("SELECT id, username, name, role FROM users WHERE id = ?", [id]);
      if (!user) {
        return reply.code(401).send({ error: "用户不存在" });
      }
      return { user };
    } catch {
      return reply.code(401).send({ error: "令牌无效" });
    }
  });
}

module.exports = authRoutes;
