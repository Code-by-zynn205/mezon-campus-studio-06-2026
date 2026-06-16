import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

const ShrimpMarketplaceModule = buildModule("ShrimpMarketplaceModule", (m) => {
  const shrimpMarketplace = m.contract("ShrimpMarketplace");

  return { shrimpMarketplace };
});

export default ShrimpMarketplaceModule;
