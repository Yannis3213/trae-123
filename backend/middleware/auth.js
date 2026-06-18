function registerAuthHook(fastify) {
  fastify.addHook('onRequest', (request, reply, done) => {
    if (request.url === '/api/auth/login') {
      return done();
    }

    const userId = request.headers['x-user-id'] || request.query?.userId;
    if (!userId) {
      reply.code(401).send({ success: false, message: '未提供用户身份信息' });
      return;
    }

    done();
  });
}

module.exports = { registerAuthHook };
