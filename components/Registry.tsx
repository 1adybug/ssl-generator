import { FC, ReactNode, useEffect } from "react"

import { StyleProvider } from "@ant-design/cssinjs"
import { ConfigProvider } from "antd"
import { MessageInstance } from "antd/es/message/interface"
import useMessage from "antd/es/message/useMessage"
import zhCN from "antd/locale/zh_CN"

export interface RegistryProps {
    children?: ReactNode
}

declare global {
    var message: MessageInstance
}

const Registry: FC<RegistryProps> = ({ children }) => {
    const [message, context] = useMessage()

    useEffect(() => {
        globalThis.message = message
    }, [message])

    return (
        <StyleProvider hashPriority="high" layer>
            <ConfigProvider locale={zhCN} theme={{ token: { fontFamily: "Source Han Sans SC VF" } }}>
                {context}
                {children}
            </ConfigProvider>
        </StyleProvider>
    )
}

export default Registry
