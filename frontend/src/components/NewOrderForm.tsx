import { useState } from 'react';
import {
  Utensils,
  DollarSign,
  Store,
  Save,
  Send,
  X,
  AlertCircle,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { apiClient } from '../api/client';
import { useAuthStore } from '../store/authStore';
import type { Priority, DishOrder } from '../types';
import { PRIORITY_LABELS, PRIORITY_COLORS } from '../types';

interface FormData {
  title: string;
  priority: Priority;
  deadline: string;
  dish_name: string;
  dish_category: string;
  recipe: string;
  dish_image: string;
  cost_price: string;
  sale_price: string;
  gross_margin: string;
  promotion_strategy: string;
  store_scope: string;
  launch_date: string;
  sale_period: string;
}

interface SectionProps {
  title: string;
  icon: any;
  color: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
}

function Section({ title, icon: Icon, color, children, defaultOpen = true }: SectionProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  
  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full px-6 py-4 flex items-center justify-between hover:bg-gray-50 transition-colors"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg flex items-center justify-center" style={{ backgroundColor: `${color}20` }}>
            <Icon size={20} style={{ color }} />
          </div>
          <span className="font-semibold text-gray-800">{title}</span>
        </div>
        {isOpen ? <ChevronUp size={20} className="text-gray-400" /> : <ChevronDown size={20} className="text-gray-400" />}
      </button>
      {isOpen && (
        <div className="px-6 pb-6 border-t border-gray-100">
          {children}
        </div>
      )}
    </div>
  );
}

interface FormFieldProps {
  label: string;
  name: string;
  value: string;
  onChange: (name: string, value: string) => void;
  type?: string;
  placeholder?: string;
  required?: boolean;
  textarea?: boolean;
  rows?: number;
}

function FormField({ 
  label, name, value, onChange, type = 'text', 
  placeholder, required, textarea, rows = 3 
}: FormFieldProps) {
  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">
        {label} {required && <span className="text-red-500">*</span>}
      </label>
      {textarea ? (
        <textarea
          value={value}
          onChange={(e) => onChange(name, e.target.value)}
          placeholder={placeholder}
          rows={rows}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
        />
      ) : (
        <input
          type={type}
          value={value}
          onChange={(e) => onChange(name, e.target.value)}
          placeholder={placeholder}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
        />
      )}
    </div>
  );
}

export default function NewOrderForm() {
  const { user } = useAuthStore();
  const [formData, setFormData] = useState<FormData>({
    title: '',
    priority: 'MEDIUM',
    deadline: '',
    dish_name: '',
    dish_category: '',
    recipe: '',
    dish_image: '',
    cost_price: '',
    sale_price: '',
    gross_margin: '',
    promotion_strategy: '',
    store_scope: '',
    launch_date: '',
    sale_period: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleChange = (name: string, value: string) => {
    setFormData(prev => ({ ...prev, [name]: value }));
    
    if ((name === 'cost_price' || name === 'sale_price') && formData.cost_price && formData.sale_price) {
      const cost = name === 'cost_price' ? parseFloat(value) || 0 : parseFloat(formData.cost_price) || 0;
      const sale = name === 'sale_price' ? parseFloat(value) || 0 : parseFloat(formData.sale_price) || 0;
      if (sale > 0 && cost > 0) {
        const margin = ((sale - cost) / sale * 100).toFixed(2);
        setFormData(prev => ({ ...prev, gross_margin: margin }));
      }
    }
  };

  const validate = (): boolean => {
    if (!formData.title.trim()) {
      setError('请输入菜品上新单标题');
      return false;
    }
    if (!formData.dish_name.trim()) {
      setError('请输入菜品名称');
      return false;
    }
    if (!formData.dish_category.trim()) {
      setError('请输入菜品分类');
      return false;
    }
    if (!formData.deadline) {
      setError('请选择截止时间');
      return false;
    }
    return true;
  };

  const handleSave = async (submitNow: boolean) => {
    if (!validate()) return;
    
    setSubmitting(true);
    setError(null);

    try {
      const orderData: Partial<DishOrder> = {
        ...formData,
        cost_price: formData.cost_price ? parseFloat(formData.cost_price) : undefined,
        sale_price: formData.sale_price ? parseFloat(formData.sale_price) : undefined,
        gross_margin: formData.gross_margin ? parseFloat(formData.gross_margin) : undefined,
      };

      const response = await apiClient.createOrder(orderData);
      
      if (response.success && response.data) {
        if (submitNow) {
          const submitResponse = await apiClient.submitOrder(response.data.id, response.data.version);
          if (submitResponse.success) {
            window.location.href = '/orders';
          } else {
            setError(submitResponse.error?.message || '提交失败');
          }
        } else {
          window.location.href = '/orders';
        }
      } else {
        setError(response.error?.message || '保存失败');
      }
    } catch (err: any) {
      setError(err.message || '操作失败');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = () => {
    window.location.href = '/orders';
  };

  return (
    <div className="max-w-5xl mx-auto p-6">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">新建菜品上新单</h1>
          <p className="text-gray-500 mt-1">填写菜品信息并提交审核</p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={handleCancel}
            className="px-4 py-2 text-gray-600 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors flex items-center gap-2"
          >
            <X size={18} />
            取消
          </button>
          <button
            onClick={() => handleSave(false)}
            disabled={submitting}
            className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors flex items-center gap-2 disabled:opacity-50"
          >
            <Save size={18} />
            保存草稿
          </button>
          <button
            onClick={() => handleSave(true)}
            disabled={submitting}
            className="px-6 py-2 text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-2 disabled:opacity-50"
          >
            <Send size={18} />
            {submitting ? '提交中...' : '提交审核'}
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3">
          <AlertCircle size={20} className="text-red-500 flex-shrink-0 mt-0.5" />
          <span className="text-red-700">{error}</span>
        </div>
      )}

      <div className="space-y-6">
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
          <h3 className="font-semibold text-gray-800 mb-4">基本信息</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField
              label="菜品上新单标题"
              name="title"
              value={formData.title}
              onChange={handleChange}
              placeholder="如：2024夏季新品-麻辣小龙虾上新"
              required
            />
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                优先级 <span className="text-red-500">*</span>
              </label>
              <select
                value={formData.priority}
                onChange={(e) => handleChange('priority', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {(['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as Priority[]).map(p => (
                  <option key={p} value={p}>
                    {PRIORITY_LABELS[p]}
                  </option>
                ))}
              </select>
            </div>
            <FormField
              label="截止时间"
              name="deadline"
              type="date"
              value={formData.deadline}
              onChange={handleChange}
              required
            />
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">创建人</label>
              <div className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-gray-600">
                {user?.name} ({user?.role === 'STORE_MANAGER' ? '门店店长' : user?.role})
              </div>
            </div>
          </div>
        </div>

        <Section title="菜单上新" icon={Utensils} color="#3498db">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4">
            <FormField
              label="菜品名称"
              name="dish_name"
              value={formData.dish_name}
              onChange={handleChange}
              placeholder="如：麻辣小龙虾"
              required
            />
            <FormField
              label="菜品分类"
              name="dish_category"
              value={formData.dish_category}
              onChange={handleChange}
              placeholder="如：招牌菜/热菜/凉菜/汤品"
              required
            />
            <div className="md:col-span-2">
              <FormField
                label="配方说明"
                name="recipe"
                value={formData.recipe}
                onChange={handleChange}
                placeholder="详细描述菜品配方、制作工艺、食材要求等"
                textarea
                rows={4}
              />
            </div>
            <div className="md:col-span-2">
              <FormField
                label="菜品图片URL"
                name="dish_image"
                value={formData.dish_image}
                onChange={handleChange}
                placeholder="https://example.com/dish.jpg"
              />
            </div>
          </div>
        </Section>

        <Section title="价格审批" icon={DollarSign} color="#27ae60">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4">
            <FormField
              label="成本价（元）"
              name="cost_price"
              type="number"
              value={formData.cost_price}
              onChange={handleChange}
              placeholder="如：38.00"
            />
            <FormField
              label="售价（元）"
              name="sale_price"
              type="number"
              value={formData.sale_price}
              onChange={handleChange}
              placeholder="如：88.00"
            />
            <FormField
              label="毛利率（%）"
              name="gross_margin"
              value={formData.gross_margin}
              onChange={handleChange}
              placeholder="自动计算，可手动调整"
            />
            <div className="md:col-span-3">
              <FormField
                label="促销策略"
                name="promotion_strategy"
                value={formData.promotion_strategy}
                onChange={handleChange}
                placeholder="如：开业首周8折、会员专享价、买一送一等"
                textarea
                rows={2}
              />
            </div>
          </div>
        </Section>

        <Section title="门店发布" icon={Store} color="#9b59b6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4">
            <FormField
              label="发布门店范围"
              name="store_scope"
              value={formData.store_scope}
              onChange={handleChange}
              placeholder="如：全部门店、华东区域、指定门店列表"
            />
            <FormField
              label="上架日期"
              name="launch_date"
              type="date"
              value={formData.launch_date}
              onChange={handleChange}
            />
            <div className="md:col-span-2">
              <FormField
                label="售卖周期"
                name="sale_period"
                value={formData.sale_period}
                onChange={handleChange}
                placeholder="如：2024年6月1日-2024年8月31日、长期供应"
              />
            </div>
          </div>
        </Section>
      </div>
    </div>
  );
}
