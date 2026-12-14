import { Folder, registerRoot, Still } from "remotion";
import { Couverture } from "./Couverture";
import { COUVERTURES } from "./couvertures";

// Point d'entrée séparé : les couvertures du blog, rendues par
// scripts/rendre-couvertures-blog.mjs. Ouvrir dans le Studio avec
//   npx remotion studio src/blog/index.tsx
const Racine: React.FC = () => (
  <Folder name="Blog">
    {COUVERTURES.map(({ fichier, ...props }) => (
      <Still key={fichier} id={`Blog-${fichier}`} component={Couverture} width={1600} height={1000} defaultProps={props} />
    ))}
  </Folder>
);

registerRoot(Racine);
