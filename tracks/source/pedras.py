"""The land of Black Rocks Valley, an invented circuit: there is no real terrain to fetch, so the valley is a smooth
surface through the heights the lap was given in circuits.py."""
import numpy as np
from pyproj import CRS, Transformer
from scipy.interpolate import RBFInterpolator


def land(name, box):
    from circuits import CIRCUITS

    c = CIRCUITS[name]
    lon, lat = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2
    local = Transformer.from_crs(4326, CRS.from_proj4(f'+proj=tmerc +lat_0={lat} +lon_0={lon} +k=1 +ellps=WGS84'), always_xy=True)
    spots = np.array(c['spots'] + c['pit_spots'], float)
    surface = RBFInterpolator(spots[:, :2], spots[:, 2], kernel='thin_plate_spline', smoothing=40.0)
    low, high = spots[:, 2].min() - 6, spots[:, 2].max() + 12

    def height(lon, lat):
        x, y = local.transform(np.asarray(lon, float), np.asarray(lat, float))
        shape = np.shape(x)
        h = surface(np.column_stack([np.ravel(x), np.ravel(y)]))
        # Far from the lap such a surface runs off up or down for ever.
        return np.clip(h, low, high).reshape(shape)

    return height
