import { Box } from "@mui/material";
// import Header from "./components/Header";
import BlocklyEditor from "./components/BlocklyEditor";
import Footer from "./components/Footer";
import School from "./components/School";
import Settings from "./components/Settings";
import Tools from "./components/Tools";
import useAppStore from "./stores/app";

function App() {
  const showSettings = useAppStore((state) => state.showSettings);
  const showSchool = useAppStore((state) => state.showSchool);
  const showTools = useAppStore((state) => state.showTools);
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
        {showTools && <Tools />}
      </Box>
      <Footer />
    </Box>
  );
}

export default App;
