import {
    CopyOutlined,
    DownloadOutlined,
    KeyOutlined,
    QuestionCircleOutlined,
    ReloadOutlined,
    SafetyCertificateOutlined,
} from "@ant-design/icons"
import {
    Alert,
    Button,
    Descriptions,
    Empty,
    Form,
    Input,
    InputNumber,
    Select,
    Space,
    Tabs,
    Tag,
    Tooltip,
    Typography,
} from "antd"
import { FC, ReactNode, useState } from "react"

import {
    type CertificateGeneratorInput,
    type GeneratedCertificateBundle,
    type GeneratedCertificateFile,
    downloadPemFile,
    generateSelfSignedCertificate,
} from "../utils/certificate"

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("zh-CN", {
    dateStyle: "medium",
    timeStyle: "short",
})

const SAN_PLACEHOLDER = [
    "example.com",
    "*.example.com",
    "api.example.com",
    "localhost",
    "192.168.1.10",
    "2001:db8::10",
    "https://demo.example.com:8443/path",
].join("\n")

const renderFieldLabel = (label: string, description: ReactNode): ReactNode => (
    <span className="inline-flex items-center gap-1.5 text-slate-700">
        <span>{label}</span>
        <Tooltip
            placement="topLeft"
            classNames={{ root: "field-help-tooltip" }}
            title={<div className="max-w-[280px] text-xs leading-5">{description}</div>}
        >
            <QuestionCircleOutlined className="cursor-help text-slate-400 transition-colors hover:text-slate-600" />
        </Tooltip>
    </span>
)

const INITIAL_VALUES: CertificateGeneratorInput = {
    commonName: "",
    subjectAltNameInput: "",
    organizationName: "",
    organizationalUnitName: "",
    countryName: "",
    stateOrProvinceName: "",
    localityName: "",
    validDays: 3650,
    keySize: 2048,
}

const formatDateTime = (value: string): string => DATE_TIME_FORMATTER.format(new Date(value))

const SelfSignedCertificateGenerator: FC = () => {
    const [form] = Form.useForm<CertificateGeneratorInput>()
    const [isGenerating, setIsGenerating] = useState(false)
    const [result, setResult] = useState<GeneratedCertificateBundle | null>(null)

    const handleGenerate = async (values: CertificateGeneratorInput): Promise<void> => {
        setIsGenerating(true)

        try {
            const nextResult = await generateSelfSignedCertificate(values)
            setResult(nextResult)
            globalThis.message?.success(`已生成 ${nextResult.commonName} 的自签 HTTPS 证书。`)
        } catch (error) {
            const messageText = error instanceof Error ? error.message : "证书生成失败，请稍后再试。"
            globalThis.message?.error(messageText)
        } finally {
            setIsGenerating(false)
        }
    }

    const handleReset = (): void => {
        form.resetFields()
        setResult(null)
    }

    const handleCopy = async (file: GeneratedCertificateFile): Promise<void> => {
        try {
            await navigator.clipboard.writeText(file.content)
            globalThis.message?.success(`${file.label} 已复制到剪贴板。`)
        } catch {
            globalThis.message?.error("复制失败，请检查浏览器权限。")
        }
    }

    const handleDownloadAll = (): void => {
        if (!result) {
            return
        }

        for (const file of result.files) {
            downloadPemFile(file)
        }

        globalThis.message?.success("已触发 PEM 文件下载。")
    }

    return (
        <main className="min-h-full bg-[radial-gradient(circle_at_top_left,_rgba(245,158,11,0.16),_transparent_26%),radial-gradient(circle_at_bottom_right,_rgba(14,165,233,0.18),_transparent_28%),linear-gradient(180deg,_#f8fafc_0%,_#eef2ff_100%)] lg:h-screen lg:overflow-hidden">
            <div className="mx-auto flex min-h-full max-w-7xl flex-col px-4 py-4 sm:px-6 lg:h-full lg:px-8">
                <section className="mb-4 rounded-[26px] border border-white/70 bg-white/80 px-4 py-4 shadow-[0_26px_80px_-56px_rgba(15,23,42,0.75)] backdrop-blur sm:px-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                            <Typography.Title level={2} className="!mb-1 !text-xl !font-semibold !text-slate-950 sm:!text-2xl">
                                自签 HTTPS 证书生成器
                            </Typography.Title>
                            <Typography.Paragraph className="!mb-0 !max-w-3xl !text-sm !leading-6 !text-slate-600">
                                私钥与证书仅在浏览器内生成。下载后的 `cert.pem`、`privkey.pem` 和 `fullchain.pem`
                                可直接用于自定义证书上传。
                                <Typography.Text className="!text-amber-700">
                                    {" "}
                                    注意：自签证书默认不受浏览器信任，如需消除风险提示，还需要把证书导入客户端信任链。
                                </Typography.Text>
                            </Typography.Paragraph>
                        </div>

                        <Space wrap size={[8, 8]}>
                            <Tag className="!m-0 !rounded-full !border-0 !bg-slate-900 !px-3 !py-1 !text-xs !font-medium !text-white">
                                本地生成
                            </Tag>
                            <Tag color="gold">RSA + SAN</Tag>
                            <Tag color="geekblue">PEM 下载</Tag>
                        </Space>
                    </div>
                </section>

                <div className="grid gap-4 lg:min-h-0 lg:flex-1 xl:grid-cols-[360px_minmax(0,1fr)]">
                    <section className="rounded-[26px] border border-white/70 bg-white/85 p-4 shadow-[0_24px_70px_-56px_rgba(15,23,42,0.72)] backdrop-blur sm:p-5 lg:flex lg:min-h-0 lg:flex-col">
                        <div className="mb-4 flex items-start gap-3">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-slate-900 text-base text-white">
                                <SafetyCertificateOutlined />
                            </div>
                            <div>
                                <Typography.Title level={4} className="!mb-1 !text-slate-950">
                                    证书参数
                                </Typography.Title>
                                <Typography.Paragraph className="!mb-0 !text-xs !leading-5 !text-slate-500">
                                    Common Name 会自动加入 SAN。
                                </Typography.Paragraph>
                            </div>
                        </div>

                            <Form
                                form={form}
                                layout="vertical"
                                initialValues={INITIAL_VALUES}
                                onFinish={handleGenerate}
                                autoComplete="off"
                                className="certificate-form lg:min-h-0 lg:flex-1 lg:overflow-auto lg:pr-1"
                            >
                            <Form.Item
                                label={renderFieldLabel(
                                    "Common Name",
                                    "证书主体的主域名或主机名。支持域名、通配符域名、localhost、IPv4、IPv6，也可以直接粘贴 URL，系统会自动提取主机名。",
                                )}
                                name="commonName"
                                required
                                rules={[{ required: true, message: "请输入域名、通配符域名或 IP。" }]}
                            >
                                <Input placeholder="example.com" />
                            </Form.Item>

                            <Form.Item
                                label={renderFieldLabel(
                                    "可用域名 / IP 列表（SAN）",
                                    "证书可用于哪些域名或 IP，主要看这里。支持普通域名、通配符域名、子域名、localhost、IPv4、IPv6 和 URL。多个值可用换行、逗号或分号分隔；Common Name 会自动加入其中。若填写 *.example.com，它只匹配子域名，不包含 example.com 本身。",
                                )}
                                name="subjectAltNameInput"
                            >
                                <Input.TextArea
                                    placeholder={SAN_PLACEHOLDER}
                                    autoSize={{ minRows: 7, maxRows: 7 }}
                                />
                            </Form.Item>

                            <div className="grid gap-3 sm:grid-cols-2">
                                <Form.Item
                                    label={renderFieldLabel(
                                        "有效期（天）",
                                        "证书从签发时间开始可使用的天数。默认 3650 天，也就是约 10 年；证书必须有到期时间，不能设置为真正永久。",
                                    )}
                                    name="validDays"
                                    required
                                    rules={[{ required: true, message: "请输入有效天数。" }]}
                                >
                                    <InputNumber className="!w-full" min={1} max={3650} />
                                </Form.Item>

                                <Form.Item
                                    label={renderFieldLabel(
                                        "RSA 位数",
                                        "RSA 密钥长度。2048 位兼顾兼容性和速度，3072 位更强，4096 位更安全但生成更慢、握手开销也更高。",
                                    )}
                                    name="keySize"
                                    required
                                    rules={[{ required: true, message: "请选择 RSA 位数。" }]}
                                >
                                    <Select
                                        options={[
                                            { label: "2048 位（推荐）", value: 2048 },
                                            { label: "3072 位", value: 3072 },
                                            { label: "4096 位（更慢）", value: 4096 },
                                        ]}
                                    />
                                </Form.Item>
                            </div>

                            <div className="grid gap-3 sm:grid-cols-2">
                                <Form.Item
                                    label={renderFieldLabel(
                                        "组织名",
                                        "X.509 Subject 中的 O 字段，通常填写公司、团队或项目名称。可留空，不影响证书可用性。",
                                    )}
                                    name="organizationName"
                                >
                                    <Input placeholder="Example Inc." />
                                </Form.Item>

                                <Form.Item
                                    label={renderFieldLabel(
                                        "部门",
                                        "X.509 Subject 中的 OU 字段，通常用于标识部门、环境或用途，例如 Infra、DevOps、Lab。",
                                    )}
                                    name="organizationalUnitName"
                                >
                                    <Input placeholder="Infrastructure" />
                                </Form.Item>

                                <Form.Item
                                    label={renderFieldLabel(
                                        "国家/地区代码",
                                        "X.509 Subject 中的 C 字段，只接受两位字母国家或地区代码，例如 CN、US、SG。",
                                    )}
                                    name="countryName"
                                    rules={[
                                        {
                                            validator: (_, value?: string) => {
                                                if (!value || /^[a-z]{2}$/i.test(value.trim())) {
                                                    return Promise.resolve()
                                                }

                                                return Promise.reject(
                                                    new Error("国家/地区代码需为两位字母，例如 CN、US。"),
                                                )
                                            },
                                        },
                                    ]}
                                >
                                    <Input maxLength={2} placeholder="CN" />
                                </Form.Item>

                                <Form.Item
                                    label={renderFieldLabel(
                                        "省/州",
                                        "X.509 Subject 中的 ST 字段，可填写省份、州或地区名称，用于补充主体信息。",
                                    )}
                                    name="stateOrProvinceName"
                                >
                                    <Input placeholder="Guangdong" />
                                </Form.Item>

                                <Form.Item
                                    label={renderFieldLabel(
                                        "城市",
                                        "X.509 Subject 中的 L 字段，可填写城市或地区名。这个字段是可选的，不影响证书签发。",
                                    )}
                                    name="localityName"
                                    className="sm:col-span-2"
                                >
                                    <Input placeholder="Shenzhen" />
                                </Form.Item>
                            </div>

                            <Space wrap size="small" className="!mt-3">
                                <Button
                                    type="primary"
                                    htmlType="submit"
                                    loading={isGenerating}
                                    icon={<SafetyCertificateOutlined />}
                                >
                                    生成自签证书
                                </Button>
                                <Button icon={<ReloadOutlined />} onClick={handleReset}>
                                    重置
                                </Button>
                            </Space>
                        </Form>
                    </section>

                    <section className="rounded-[26px] border border-slate-200/80 bg-slate-950 p-4 text-white shadow-[0_24px_70px_-56px_rgba(15,23,42,0.88)] sm:p-5 lg:flex lg:min-h-0 lg:flex-col">
                        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                            <div className="space-y-1">
                                <Typography.Title level={4} className="!mb-0 !text-white">
                                    PEM 下载与预览
                                </Typography.Title>
                                <Typography.Paragraph className="!mb-0 !text-xs !leading-5 !text-slate-300">
                                    生成后可直接复制证书内容。
                                    <br />
                                    也可以下载 PEM 文件。
                                </Typography.Paragraph>
                            </div>

                            {result ? (
                                <Button
                                    icon={<DownloadOutlined />}
                                    onClick={handleDownloadAll}
                                    className="!border-white/15 !bg-white/10 !text-white hover:!border-white/30 hover:!bg-white/15 hover:!text-white"
                                >
                                    下载全部
                                </Button>
                            ) : null}
                        </div>

                        {result ? (
                            <div className="space-y-4 lg:min-h-0 lg:flex-1 lg:overflow-auto lg:pr-1">
                                <div className="rounded-[22px] border border-white/10 bg-white/5 p-4">
                                    <Descriptions
                                        bordered
                                        size="small"
                                        column={{ xs: 1, md: 2 }}
                                        className="[&_.ant-descriptions-item-label]:!bg-white/5 [&_.ant-descriptions-item-label]:!text-slate-300 [&_.ant-descriptions-item-content]:!bg-transparent [&_.ant-descriptions-item-content]:!text-white [&_.ant-descriptions-view]:!border-white/10"
                                    >
                                        <Descriptions.Item label="Common Name">{result.commonName}</Descriptions.Item>
                                        <Descriptions.Item label="RSA 位数">{result.keySize}</Descriptions.Item>
                                        <Descriptions.Item label="序列号">{result.serialNumber}</Descriptions.Item>
                                        <Descriptions.Item label="生效时间">{formatDateTime(result.validFrom)}</Descriptions.Item>
                                        <Descriptions.Item label="过期时间">{formatDateTime(result.validTo)}</Descriptions.Item>
                                        <Descriptions.Item label="SAN">
                                            <Space wrap>
                                                {result.altNames.map(item => (
                                                    <Tag
                                                        key={`${item.kind}-${item.value}`}
                                                        color={item.kind === "IP" ? "geekblue" : "gold"}
                                                    >
                                                        {item.kind}: {item.value}
                                                    </Tag>
                                                ))}
                                            </Space>
                                        </Descriptions.Item>
                                    </Descriptions>
                                </div>

                                <Alert
                                    showIcon
                                    type="info"
                                    title="上传建议"
                                    description="证书内容使用 cert.pem，私钥使用 privkey.pem；若目标平台要求完整链文件，可使用 fullchain.pem。"
                                />

                                <Tabs
                                    defaultActiveKey="certificate"
                                    size="small"
                                    className="[&_.ant-tabs-tab-btn]:!text-slate-300 [&_.ant-tabs-ink-bar]:!bg-amber-400 [&_.ant-tabs-tab.ant-tabs-tab-active_.ant-tabs-tab-btn]:!text-white"
                                    items={result.files.map(file => ({
                                        key: file.id,
                                        label: file.label,
                                        children: (
                                            <div className="space-y-4">
                                                <div className="flex flex-wrap items-start justify-between gap-4">
                                                    <div>
                                                        <Typography.Text className="!block !text-xs !text-slate-200">
                                                            {file.filename}
                                                        </Typography.Text>
                                                        <Typography.Paragraph className="!mb-0 !mt-1 !text-xs !leading-5 !text-slate-400">
                                                            {file.description}
                                                        </Typography.Paragraph>
                                                    </div>
                                                    <Space wrap size="small">
                                                        <Button
                                                            size="small"
                                                            icon={<CopyOutlined />}
                                                            onClick={() => {
                                                                void handleCopy(file)
                                                            }}
                                                        >
                                                            复制
                                                        </Button>
                                                        <Button
                                                            type="primary"
                                                            size="small"
                                                            icon={
                                                                file.id === "privateKey" ? (
                                                                    <KeyOutlined />
                                                                ) : (
                                                                    <DownloadOutlined />
                                                                )
                                                            }
                                                            onClick={() => {
                                                                downloadPemFile(file)
                                                            }}
                                                        >
                                                            下载
                                                        </Button>
                                                    </Space>
                                                </div>

                                                <Input.TextArea
                                                    value={file.content}
                                                    readOnly
                                                    autoSize={{ minRows: 10 }}
                                                    style={{ resize: "none" }}
                                                    className="!rounded-2xl !border-white/10 !bg-slate-900 !font-mono !text-xs !leading-6 !text-slate-100"
                                                />
                                            </div>
                                        ),
                                    }))}
                                />
                            </div>
                        ) : (
                            <div className="flex min-h-[260px] items-center justify-center rounded-[22px] border border-dashed border-white/15 bg-white/5 lg:min-h-0 lg:flex-1">
                                <Empty
                                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                                    description={
                                        <div className="space-y-2 text-center">
                                            <Typography.Text className="!block !text-sm !text-slate-200">
                                                还没有生成证书
                                            </Typography.Text>
                                            <Typography.Paragraph className="!mb-0 !text-xs !leading-5 !text-slate-400">
                                                左侧填写参数后，这里会展示预览和下载按钮。
                                            </Typography.Paragraph>
                                        </div>
                                    }
                                />
                            </div>
                        )}
                    </section>
                </div>
            </div>
        </main>
    )
}

export default SelfSignedCertificateGenerator
