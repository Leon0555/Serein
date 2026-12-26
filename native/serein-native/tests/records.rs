#![cfg(feature = "egui")]
use serein_native::{
    Preferences, egui,
    ui::{self, CalendarDate, DateInput, DateRangeField, GridCell, GridColumn, GridRow, Tone},
};

#[test]
fn single_dates_keep_invalid_drafts_and_validate_gregorian_centuries() {
    for day in [
        "0000-01-01",
        "1900-02-29",
        "2100-02-29",
        "2028-02-30",
        "2028-13-01",
        "2028-2-9",
        "2028-02-00",
        "2028-02-💫",
        "-001-01-01",
    ] {
        let input = DateInput {
            text: day.to_owned(),
        };
        assert!(input.validated().is_err(), "{day}");
        assert_eq!(input.text, day);
    }
    let leap = CalendarDate::new(2000, 2, 29).unwrap();
    let start = DateInput {
        text: " 2000-02-29 ".into(),
    };
    assert_eq!(start.validated(), Ok(Some(leap)));
    assert_eq!(leap.to_string(), "2000-02-29");
    let mut dates = DateRangeField {
        start,
        end: Default::default(),
    };
    let range = dates.validated().unwrap();
    assert!(range.contains(leap));
    assert!(range.contains("9999-12-31".parse().unwrap()));
    assert!(!range.contains("2000-02-28".parse().unwrap()));
    dates.end.text = "2000-02-28".into();
    assert!(dates.validated().is_err());
    dates.clear(&egui::Context::default(), egui::Id::unique("dates"));
    assert!(
        dates
            .validated()
            .unwrap()
            .contains("0001-01-01".parse().unwrap())
    );
}

/// An application can use non-numeric keys without implementing any row commands.
struct Asset(&'static str);
impl GridRow for Asset {
    type Key = &'static str;
    type Action = ();
    fn key(&self) -> Self::Key {
        self.0
    }
    fn label(&self) -> &str {
        self.0
    }
    fn cell(&self, index: usize) -> GridCell<'_> {
        if index == 0 {
            GridCell::Text(self.0)
        } else {
            GridCell::Status("待校对", Tone::Warning)
        }
    }
}

#[test]
fn an_independent_host_controls_selection_even_across_disjoint_views() {
    let ctx = egui::Context::default();
    let a = Preferences::default().resolve(false, false);
    let mut table = ui::DataGrid::default();
    let mut selected = std::collections::BTreeSet::from(["poster"]);
    let cols = [
        GridColumn {
            label: "素材",
            min: 80.,
            weight: 2.,
        },
        GridColumn {
            label: "状态",
            min: 72.,
            weight: 1.,
        },
    ];
    let data = [Asset("photo"), Asset("poster")];
    let mut date = DateInput {
        text: "2028-10-01".into(),
    };
    for rows in [&data[..1], &data[1..], &data[..0], &data[..]] {
        let mut frame = ctx.run_ui(
            egui::RawInput {
                screen_rect: Some(egui::Rect::from_min_size(
                    egui::Pos2::ZERO,
                    egui::vec2(580., 350.),
                )),
                ..Default::default()
            },
            |ui| {
                date.show(ui, a, egui::Id::unique("due"), "到期日期");
                let event = table.show(
                    ui,
                    a,
                    egui::Id::unique("assets"),
                    "素材库",
                    &cols,
                    rows,
                    &mut selected,
                );
                assert!(event.is_none());
            },
        );
        frame.textures_delta.clear();
        assert_eq!(selected, std::collections::BTreeSet::from(["poster"]));
        assert_eq!(date.validated().unwrap().unwrap().ymd(), (2028, 10, 1));
    }
}
