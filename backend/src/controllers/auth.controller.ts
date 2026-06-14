import { Request, Response } from 'express';
import { AuthService } from '../services/auth.service.js';

export class AuthController {
  private authService = new AuthService();

  login = (req: Request, res: Response) => {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({
        success: false,
        error: {
          type: 'DATA_CONFLICT',
          message: '用户名和密码不能为空',
        },
      });
    }

    const result = this.authService.login(username, password);

    if (!result) {
      return res.status(401).json({
        success: false,
        error: {
          type: 'PERMISSION_DENIED',
          message: '用户名或密码错误',
        },
      });
    }

    res.json({
      success: true,
      data: {
        token: result.token,
        user: result.user,
      },
      message: '登录成功',
    });
  };

  me = (req: Request, res: Response) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: {
          type: 'PERMISSION_DENIED',
          message: '未登录',
        },
      });
    }

    res.json({
      success: true,
      data: req.user,
    });
  };
}
