import { Box } from "@mui/material";
// import Header from "./components/Header";
import BlocklyEditor from "./components/BlocklyEditor";
import EspInstallDialog from "./components/EspInstallDialog";
import Footer from "./components/Footer";
import School from "./components/School";
import Settings from "./components/Settings";
import useAppStore from "./stores/app";

function App() {
  const showSettings = useAppStore((state) => state.showSettings);
  const showSchool = useAppStore((state) => state.showSchool);
  const showEspInstall = useAppStore((state) => state.showEspInstall);
  return (
    <Box
      display={"flex"}
      flexDirection={"column"}
      height={"100dvh"}
      width={"100%"}
      overflow="hidden"
    >
      {/* <Header /> */}
      <Box flex={1} display={"flex"} flexDirection={"column"} minHeight={0}>
        <BlocklyEditor />
        {showSettings && <Settings />}
        {showSchool && <School />}
        {showEspInstall && <EspInstallDialog />}
      </Box>
      <Footer />
    </Box>
  );
}

export default App;
