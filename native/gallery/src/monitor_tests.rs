use super::monitor_data::*;
use serein_charts::TimeWindow;

#[test]
fn a_range_has_one_source_of_truth_for_the_kpis_and_charts() {
    let data = Feed::default();
    let mut window = TimeWindow::default();
    assert!(window.select("14:15", "14:00", 899).is_err());
    window.select("14:00", "14:14", 899).unwrap();
    let result = data.summarize(window.bounds(899), Scenario::Normal);
    assert_eq!(result.rows.len(), 15);
    assert_eq!(result.total.count(), 15096);
    assert_eq!(result.total.completed, 12325);
    assert_eq!(result.total.elapsed, 1166872);
    assert_eq!(result.total.failed, 878);
    assert_eq!(
        result.services.iter().map(|x| x.count()).sum::<u64>(),
        15096
    );
    assert_eq!(
        result
            .rows
            .iter()
            .find(|r| r.minute == 849)
            .unwrap()
            .value
            .unwrap()
            .count(),
        0
    );
    let missing = data.summarize(window.bounds(900), Scenario::Partial);
    assert_eq!(missing.gaps, 1);
    assert_eq!(missing.rows.len(), 15);
    assert!(missing.total.count() < 15096);
    let empty = data.summarize(window.bounds(900), Scenario::Empty);
    assert!(empty.empty());
}

#[test]
fn zero_traffic_is_a_measurement_and_a_missing_interval_is_not() {
    let feed = Feed::default();
    let zero = feed.summarize((849, 849), Scenario::Normal);
    assert!(!zero.empty());
    assert_eq!(zero.total.count(), 0);
    assert_eq!(zero.total.average(), None);
    let early = feed.summarize((780, 782), Scenario::Normal);
    assert!(early.empty());
    let edge = feed.summarize((839, 840), Scenario::Normal);
    assert_eq!(edge.gaps, 1);
    assert_eq!(
        edge.total.count(),
        feed.summarize((840, 840), Scenario::Normal).total.count()
    );
}
