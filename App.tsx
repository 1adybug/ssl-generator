import { FC } from "react"

import Registry from "./components/Registry"
import SelfSignedCertificateGenerator from "./components/SelfSignedCertificateGenerator"

const App: FC = () => (
    <Registry>
        <SelfSignedCertificateGenerator />
    </Registry>
)

export default App
