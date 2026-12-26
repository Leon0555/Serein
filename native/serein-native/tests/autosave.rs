use serein_native::{Autosave, Preferences, Preset, SaveState};
use std::time::Duration;

fn ms(t: u64) -> Duration {
    Duration::from_millis(t)
}

#[test]
fn slow_save_does_not_confirm_a_newer_draft() {
    let mut s = Autosave::new(Preferences::default());
    s.edit(Preferences::from(Preset::Ocean), ms(10));
    assert!(s.next(ms(509)).is_none());
    let ocean = s.next(ms(510)).unwrap();
    assert_eq!(ocean.value.theme, Preset::Ocean);
    s.edit(Preferences::from(Preset::Iris), ms(540));
    s.edit(Preferences::from(Preset::Nocturne), ms(600));
    assert!(s.next(ms(1200)).is_none());
    s.finish(ocean.id, Ok(()));
    assert_eq!(s.state(), SaveState::Editing);
    let latest = s.next(ms(1200)).unwrap();
    assert_eq!(latest.value.theme, Preset::Nocturne);
    s.finish(ocean.id, Ok(()));
    assert_eq!(s.state(), SaveState::Saving);
    s.finish(latest.id, Ok(()));
    assert_eq!(s.state(), SaveState::Saved);
}

#[test]
fn failure_holds_the_latest_draft_until_the_user_retries() {
    let mut s = Autosave::new(Preferences::default());
    s.edit(Preferences::from(Preset::Ocean), ms(0));
    let first = s.next(ms(500)).unwrap();
    s.finish(first.id, Err(()));
    assert_eq!(s.state(), SaveState::Failed);
    s.edit(Preferences::from(Preset::Iris), ms(900));
    assert!(s.next(ms(5000)).is_none());
    assert_eq!(s.draft().theme, Preset::Iris);
    s.retry();
    let attempt = s.next(ms(5001)).unwrap();
    assert_eq!(attempt.value.theme, Preset::Iris);
    s.finish(attempt.id, Ok(()));
    assert_eq!(s.state(), SaveState::Saved);
    s.edit(Preferences::default(), ms(5010));
    s.flush();
    assert_eq!(s.next(ms(5010)).unwrap().value, Preferences::default());
}
