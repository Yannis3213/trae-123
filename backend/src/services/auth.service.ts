import jwt from 'jsonwebtoken';
import { CONFIG } from '../config/index.js';
import { UserRepository } from '../repositories/user.repository.js';
import { AuthToken, UserRole } from '../types/index.js';

export class AuthService {
  private userRepository = new UserRepository();

  login(username: string, password: string): { token: string; user: AuthToken } | null {
    const user = this.userRepository.verifyPassword(username, password);
    if (!user) return null;

    const tokenData: AuthToken = {
      userId: user.id,
      username: user.username,
      role: user.role as UserRole,
      name: user.name,
    };

    const token = jwt.sign(tokenData, CONFIG.JWT_SECRET, {
      expiresIn: CONFIG.JWT_EXPIRES_IN,
    });

    return { token, user: tokenData };
  }

  getNextHandler(currentStatus: string, action: string): { role: UserRole } | null {
    const transitions: Record<string, Record<string, { role: UserRole }>> = {
      DRAFT: {
        SUBMIT: { role: 'QC_SPECIALIST' },
      },
      PENDING_SUBMIT: {
        SUBMIT: { role: 'QC_SPECIALIST' },
      },
      PENDING_VERIFY: {
        VERIFY: { role: 'OPERATIONS_MANAGER' },
        REJECT: { role: 'STORE_MANAGER' },
      },
      REJECTED: {
        SUBMIT: { role: 'QC_SPECIALIST' },
      },
      PENDING_REVIEW: {
        REVIEW: { role: 'OPERATIONS_MANAGER' },
        REJECT: { role: 'STORE_MANAGER' },
      },
    };

    return transitions[currentStatus]?.[action] || null;
  }

  getNextStatus(currentStatus: string, action: string): string | null {
    const transitions: Record<string, Record<string, string>> = {
      DRAFT: { SUBMIT: 'PENDING_VERIFY' },
      PENDING_SUBMIT: { SUBMIT: 'PENDING_VERIFY' },
      PENDING_VERIFY: { VERIFY: 'PENDING_REVIEW', REJECT: 'REJECTED' },
      REJECTED: { SUBMIT: 'PENDING_VERIFY' },
      PENDING_REVIEW: { REVIEW: 'ARCHIVED', REJECT: 'REJECTED' },
    };

    return transitions[currentStatus]?.[action] || null;
  }

  getActionLabel(action: string): string {
    const labels: Record<string, string> = {
      SUBMIT: '提交审核',
      VERIFY: '核验通过',
      REVIEW: '复核通过',
      REJECT: '退回补正',
    };
    return labels[action] || action;
  }

  validateEvidence(orderId: string, action: string, orderRepository: any): { valid: boolean; message?: string } {
    const evidenceRequirements: Record<string, string[]> = {
      SUBMIT: ['dish_name', 'dish_category'],
      VERIFY: ['MENU', 'PRICE'],
      REVIEW: ['MENU', 'PRICE', 'STORE'],
    };

    const required = evidenceRequirements[action];
    if (!required) return { valid: true };

    const order = orderRepository.findById(orderId);
    if (!order) return { valid: false, message: '单据不存在' };

    for (const field of required) {
      if (field === 'dish_name' && !order.dish_name) {
        return { valid: false, message: '缺少菜品名称' };
      }
      if (field === 'dish_category' && !order.dish_category) {
        return { valid: false, message: '缺少菜品分类' };
      }
      if (['MENU', 'PRICE', 'STORE'].includes(field)) {
        const hasEvidence = orderRepository.hasAttachmentOfType(orderId, field);
        if (!hasEvidence) {
          const typeLabels: Record<string, string> = { MENU: '菜单上新', PRICE: '价格审批', STORE: '门店发布' };
          return { valid: false, message: `缺少${typeLabels[field]}相关证据附件` };
        }
      }
    }

    return { valid: true };
  }
}
