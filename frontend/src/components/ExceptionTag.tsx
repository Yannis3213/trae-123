import type { Component } from 'solid-js';

interface Props {
  message: string;
}

const ExceptionTag: Component<Props> = (props) => {
  const getTag = () => {
    if (props.message.includes('材料异常')) {
      return { text: '材料问题', class: 'bg-orange-100 text-orange-800' };
    }
    if (props.message.includes('状态异常')) {
      return { text: '状态问题', class: 'bg-red-100 text-red-800' };
    }
    if (props.message.includes('时限异常')) {
      return { text: '时限问题', class: 'bg-purple-100 text-purple-800' };
    }
    if (props.message.includes('权限异常')) {
      return { text: '权限问题', class: 'bg-blue-100 text-blue-800' };
    }
    return null;
  };

  const tag = getTag();
  if (!tag) return null;

  return (
    <span class={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${tag.class} mr-2`}>
      {tag.text}
    </span>
  );
};

export default ExceptionTag;
