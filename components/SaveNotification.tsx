'use client';

interface SaveNotificationProps {
  show: boolean;
  success: boolean;
  message: string;
  onClose: () => void;
}

/**
 * 保存通知弹窗组件
 * 显示保存成功或失败的消息
 */
export default function SaveNotification({
  show,
  success,
  message,
  onClose,
}: SaveNotificationProps) {
  if (!show) return null;

  return (
    <div className="fixed inset-0 flex items-center justify-center z-50 pointer-events-none" onClick={onClose}>
      {/* 居中的浮动弹窗 - 无背景遮罩 */}
      <div
        className="relative bg-white rounded-lg shadow-2xl p-6 max-w-md w-full mx-4 transform transition-all pointer-events-auto"
        style={{
          animation: 'fadeInScale 0.2s ease-out',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center mb-4">
          {success ? (
            <div className="w-10 h-10 bg-green-100 rounded-full flex items-center justify-center mr-3">
              <svg className="w-6 h-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
            </div>
          ) : (
            <div className="w-10 h-10 bg-red-100 rounded-full flex items-center justify-center mr-3">
              <svg className="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </div>
          )}
          <h3 className={`text-lg font-semibold ${success ? 'text-green-800' : 'text-red-800'}`}>
            {success ? '保存成功' : '保存失败'}
          </h3>
        </div>
        <p className="text-gray-700 mb-6 whitespace-pre-line">{message}</p>
        <div className="flex justify-end">
          <button
            onClick={onClose}
            className={`px-4 py-2 rounded-md text-sm font-medium cursor-pointer transition-colors ${
              success
                ? 'bg-green-500 hover:bg-green-600 text-white'
                : 'bg-red-500 hover:bg-red-600 text-white'
            }`}
          >
            确定
          </button>
        </div>
      </div>
    </div>
  );
}

