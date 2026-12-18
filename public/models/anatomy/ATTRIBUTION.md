# 3D Medical Atlas Assets — Attribution & Licensing

All 3D anatomical meshes in `public/models/anatomy/` are derived from open-source scientific anatomy datasets and converted to Draco-compressed glTF Binary (`.glb`) format in one shared adult coordinate system (meters, Y-up, anterior +Z).

## Required Attributions

1. **Z-Anatomy** (`skeletal.glb`, `visceral.glb`, `cardiovascular.glb`, `brain.glb`, `spleen.glb`)
   - Attribution: **Z-Anatomy — The open source atlas of anatomy — CC BY-SA 4.0**
   - Source repository: https://github.com/Z-Anatomy/Models-of-human-anatomy
   - Browser-optimized GLB export pipeline reference: https://github.com/nqwrc/3d-anatomy
   - License: [Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)](https://creativecommons.org/licenses/by-sa/4.0/)
   - Modifications made: Filtered out peripheral limb nerves, microscopic distal vascular twigs, and enveloping serosal sacs (`Pleura`, `Greater omentum`, `Falx cerebri`) for clean clinical inspection and mobile WebGL performance; retained Draco compression.

2. **BodyParts3D / Anatomography** (`body_surface.glb`, and foundational source of Z-Anatomy)
   - Attribution: **BodyParts3D, © The Database Center for Life Science (DBCLS) licensed under CC Attribution-Share Alike 2.1 Japan**
   - Official archive: https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html
   - Source mesh: `FJ2810.obj` (`FMA7163` — Adult Human Skin) from `partof_BP3D_4.0_obj_99.zip`
   - License: [Creative Commons Attribution-ShareAlike 2.1 Japan (CC BY-SA 2.1 JP)](https://creativecommons.org/licenses/by-sa/2.1/jp/deed.en)
   - Modifications made: Isolated outer epidermal connected surface (`comp 0`), oriented normals strictly outward, converted millimeters (Z-up) to Z-Anatomy's meter (Y-up) coordinate system, simplified via Meshoptimizer, and encoded with Draco compression.

## ShareAlike Compliance

Any derivative 3D mesh files redistributed from this folder remain licensed under **CC BY-SA 4.0** (compatible with **CC BY-SA 2.1 Japan**). The full upstream credit details are included at the end of this file.

---

## Full upstream license and credit details

LICENSE(S)


The content of this file is a derivative of the model from 'BodyParts3D' made by 'Z-Anatomy' in a modified version of 'Blender'

Please be sure attribute any content copied or derived from the content of this file as follows:

-"BodyParts3D - The Database Center for Life Science - CC-BY-SA 2.1 Japan"

-"Z-Anatomy - The open source atlas of anatomy - CC-BY-SA 4.0"


With regard to this content, you are licensed to:

    freely access part or whole of this database, and acquire data;
    freely redistribute part or whole of the data from this database; and
    freely create and distribute database and other derivative works based on part or whole of the data from this database,

under the license, as long as you comply with the following conditions:

    You must attribute this database in the manner specified by the author or licensor when distributing part or whole of this database or any derivative work.
    You must distribute any derivative work based on part or whole of the data from this database under the same license.

A good practice is to inform the authors when derivated works are produced.


Other models have been included and adapted:

"Brainder" and "White matter" from the University of Washington
"Cranial Nerves and Foramina - by University of Dundee, CAHID - CC-BY 4.0"
"Anatomy of the Inner Ear - by University of Dundee School of Medicine - CC-BY-NC-SA 4.0"
"Kidney - by lissiecowley - CC-BY-NC 4.0"


The license of 'Blender' is included inside 'Anatomy Blender'

The definitions of the anatomical structures come mainly from Wikipedia with very few modifications.
Its license is 'CC-BY-SA 3.0' and 'GFDL'; see this page for more information: https://en.wikipedia.org/wiki/Wikipedia:Copyrights
