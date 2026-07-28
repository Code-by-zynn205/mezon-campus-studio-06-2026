import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

// 
export default buildModule("HelloWorldModule", (m) => {
  const helloWorld = m.contract("HelloWorld", ["Xin chao Mezon Campus"]);
  return { helloWorld };
});