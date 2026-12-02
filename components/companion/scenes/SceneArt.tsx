import type { Scene } from "@/components/companion/types";
import { ForestScene } from "@/components/companion/scenes/forest/forest";
import { MatrixScene } from "@/components/companion/scenes/matrix/matrix";
import { TokyoScene } from "@/components/companion/scenes/tokyo/tokyo";
import { SpaceScene } from "@/components/companion/scenes/space/space";
import { SeaScene } from "@/components/companion/scenes/sea/sea";
import { LondonScene } from "@/components/companion/scenes/london/london";
import { ParisScene } from "@/components/companion/scenes/paris/paris";
import { CakeScene } from "@/components/companion/scenes/cake/cake";

export const SceneArt = ({ scene }: { scene: Scene }) => {
  switch (scene) {
    case "forest":
      return <ForestScene />;
    case "matrix":
      return <MatrixScene />;
    case "tokyo":
      return <TokyoScene />;
    case "space":
      return <SpaceScene />;
    case "sea":
      return <SeaScene />;
    case "london":
      return <LondonScene />;
    case "paris":
      return <ParisScene />;
    case "cake":
      return <CakeScene />;
  }
};
