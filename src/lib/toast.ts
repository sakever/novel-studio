import {toast} from 'sonner'

/** 全局轻提示：堆叠显示，替代旧版单条 flash()。保留同样的三档语义。 */
export const flash = (text: string, type: 'success' | 'error' | 'info' = 'success') => {
    if (type === 'error') toast.error(text)
    else if (type === 'info') toast.info(text)
    else toast.success(text)
}
