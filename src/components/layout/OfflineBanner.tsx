import {AlertCircle} from 'lucide-react'
import {Button} from '@/components/ui/button'

type Props = {
    busy: boolean
    onReconnect: () => void
}

export default function OfflineBanner(p: Props) {
    return <div className="flex items-start gap-3 border-b border-danger/30 bg-danger/10 px-4 py-3 text-sm">
        <AlertCircle size={18} className="mt-0.5 shrink-0 text-danger"/>
        <div className="flex-1 leading-relaxed">
            <b className="text-danger">本地服务未连接</b>
            <small className="block text-muted-foreground">
                Novel Studio 应用没有响应。请在项目根目录运行 start.bat 启动；如果服务刚刚启动，可以稍后重试。请保留当前页面，服务恢复后再保存未保存的修改。
            </small>
        </div>
        <Button variant="outline" size="sm" onClick={p.onReconnect} disabled={p.busy}>
            {p.busy ? '重试中…' : '重试连接'}
        </Button>
    </div>
}
