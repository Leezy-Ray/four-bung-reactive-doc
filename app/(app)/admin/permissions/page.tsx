import { redirect } from 'next/navigation';
import { getInitialData } from './actions';
import PermissionsClient from './PermissionsClient';

/**
 * 权限管理页面 (Server Component)
 * 
 * 在服务端预获取数据，避免客户端加载时的等待
 * - 节点树数据
 * - 用户列表
 */
export default async function PermissionsPage() {
  // 在服务端获取初始数据
  const { treeData, users, error } = await getInitialData();

  // 处理错误情况
  if (error === 'unauthorized') {
    redirect('/login');
  }

  if (error === 'forbidden') {
    redirect('/editor');
  }

  // 渲染客户端组件，传递预获取的数据
  return (
    <PermissionsClient 
      initialTreeData={treeData} 
      initialUsers={users} 
    />
  );
}
