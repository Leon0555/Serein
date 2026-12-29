//! The two renderers share a zero baseline, a sparse scale and x-monotone curves.
//! Interpolation affects paint only. Selection always addresses the raw sample.
pub(super) fn scale(peak: f64, precision: usize) -> f64 {
    let step = 10_f64
        .powf(((if peak > 0. { peak } else { 1. }) / 3.).log10().floor())
        .max(10_f64.powi(-(precision.min(10) as i32)));
    (peak / 3. / step).ceil().max(1.) * step * 3.
}

pub(super) fn labels(ys: [f32; 2], height: f32) -> [f32; 2] {
    let mut centers = ys.map(|v| v.clamp(13., height - 13.));
    if (centers[0] - centers[1]).abs() < 30. {
        let middle = ((centers[0] + centers[1]) / 2.).clamp(28., height - 28.);
        let offset = if ys[0] <= ys[1] { 15. } else { -15. };
        centers = [middle - offset, middle + offset];
    }
    centers
}

// Each uninterrupted run has its own end tangents. A gap can never become
// a control point. x and y stay inside the two adjacent sample bounds.
pub(super) fn curve(run: &[[f64; 2]], steps: usize) -> Vec<[f64; 2]> {
    if run.len() < 2 || steps < 2 {
        return run.to_vec();
    }
    let mut out = Vec::with_capacity((run.len() - 1) * steps + 1);
    out.push(run[0]);
    for (i, pair) in run.windows(2).enumerate() {
        let [[x, y], [end, finish]] = [pair[0], pair[1]];
        let a = if i == 0 { 0. } else { 0.34 };
        let b = if i + 2 == run.len() { 1. } else { 0.66 };
        for step in 1..steps {
            let t = step as f64 / steps as f64;
            let u = 1. - t;
            let tx = 3. * u * u * t * a + 3. * u * t * t * b + t * t * t;
            let ty = t * t * (3. - 2. * t);
            out.push([x + tx * (end - x), y + ty * (finish - y)]);
        }
        out.push(pair[1]);
    }
    out
}
