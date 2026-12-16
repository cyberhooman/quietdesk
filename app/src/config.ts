import { QueryClient } from "@tanstack/react-query";
import { createConfig, http } from "wagmi";
import { bscTestnet as wagmiBscTestnet } from "wagmi/chains";
import { injected } from "wagmi/connectors";
import { createConfig as createZamaConfig } from "@zama-fhe/react-sdk/wagmi";
import { bscTestnet as zamaBscTestnet } from "@zama-fhe/sdk/chains";
import { web } from "@zama-fhe/sdk/web";
import { BSC_TESTNET_RPC } from "./contracts";

export const wagmiConfig = createConfig({
  chains: [wagmiBscTestnet],
  connectors: [injected()],
  transports: {
    [wagmiBscTestnet.id]: http(BSC_TESTNET_RPC),
  },
});

export const zamaConfig = createZamaConfig({
  chains: [zamaBscTestnet],
  wagmiConfig,
  relayers: {
    [zamaBscTestnet.id]: web(),
  },
  permitTTL: 1,
  clearCredentialsOnWalletChange: true,
});

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});
