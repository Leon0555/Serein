// Model example, independent of the rendering loop. The host supplies a monotonic tick in seconds.
pub fn sample_at(now: u64, interval: u64, paused_at: Option<u64>) -> Option<u64> {
    if !matches!(interval, 1 | 2 | 5) {
        return None;
    }
    Some(paused_at.unwrap_or(now - now % interval))
}

pub fn alarm(value: Option<u64>, threshold: u64) -> Option<bool> {
    value.map(|reading| reading >= threshold)
}

#[test]
fn pause_resume_and_boundary() {
    let paused = sample_at(13, 5, None);
    assert_eq!(sample_at(23, 5, paused), Some(10));
    assert_eq!(sample_at(23, 5, None), Some(20));
    assert_eq!(sample_at(23, 0, None), None);
    assert_eq!(alarm(None, 180), None);
    assert_eq!(alarm(Some(180), 180), Some(true));
    assert_eq!(alarm(Some(179), 180), Some(false));
}
