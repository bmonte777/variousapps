"""
export_glb.py — turn a ship .blend into the .glb the app loads, and print its measured size.

Run with Blender (5.x), from the cruise-previs folder:

    blender -b tools/ships/emerald_azzurra.blend -P tools/ships/export_glb.py -- src/assets/ships/emerald_azzurra.glb

Model conventions (same as the Emerald Azzurra build script):
  * 1 unit = 1 m, waterline at z = 0, origin amidships, bow toward +X, port toward +Y.
  * Objects in a collection named "*_Cutters" are boolean helpers and are left out.
  * Lights and cameras are left out. Curves (railings) are exported as meshes.

The app turns the glTF (Y-up: bow +X, starboard +Z) into its own ship frame (bow -Z, starboard +X)
in src/lib/ships.ts. The printed dimensions are what goes into the ship's entry in
tools/generate_shots.py, so the flight plan, the clearance box and the model agree.
"""
import bpy, sys, os, json
from mathutils import Vector

out = os.path.abspath(sys.argv[sys.argv.index("--") + 1]) if "--" in sys.argv else None
if not out:
    sys.exit("Give the output path after --")

for o in list(bpy.data.objects):
    helper = any(c.name.endswith("_Cutters") for c in o.users_collection)
    if helper or o.type in ("LIGHT", "CAMERA"):
        bpy.data.objects.remove(o, do_unlink=True)

# measure what will be exported
dg = bpy.context.evaluated_depsgraph_get()
lo, hi = Vector((1e9,) * 3), Vector((-1e9,) * 3)
tris = 0
for o in bpy.context.scene.objects:
    if o.type not in ("MESH", "CURVE", "FONT") or o.hide_render:
        continue
    ev = o.evaluated_get(dg)
    me = ev.to_mesh()
    if me is None:
        continue
    me.calc_loop_triangles()
    tris += len(me.loop_triangles)
    for v in me.vertices:
        w = o.matrix_world @ v.co
        lo = Vector(map(min, lo, w)); hi = Vector(map(max, hi, w))
    ev.to_mesh_clear()

os.makedirs(os.path.dirname(out), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_yup=True, export_apply=True,
                          use_renderable=True, export_cameras=False, export_lights=False)
print("SHIP_MODEL " + json.dumps(dict(
    file=out, bytes=os.path.getsize(out), triangles=tris,
    length_overall_m=round(hi.x - lo.x, 2), beam_m=round(hi.y - lo.y, 2),
    keel_z_m=round(lo.z, 2), top_z_m=round(hi.z, 2), x_range_m=[round(lo.x, 2), round(hi.x, 2)])))
