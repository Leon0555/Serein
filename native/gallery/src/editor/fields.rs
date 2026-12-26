use super::*;
use kit::{Field, Quantity};

const DURATION: Quantity<'static> = Quantity {
    unit: "分钟",
    min: 1,
    max: 1440,
};

pub(super) const CATEGORIES: &[(u8, &str)] = &[
    (1, "插画"),
    (2, "摄影"),
    (3, "视觉设计"),
    (4, "写作"),
    (5, "开发"),
    (6, "调研"),
    (7, "其他"),
];
pub(super) const STATES: &[(u8, &str)] = &[(1, "计划中"), (2, "进行中"), (3, "已完成")];

#[derive(Clone, PartialEq, serde::Serialize, serde::Deserialize)]
pub(super) struct Record {
    pub name: String,
    pub category: Option<u8>,
    pub status: Option<u8>,
    pub duration: String,
    pub notes: String,
}
impl Default for Record {
    fn default() -> Self {
        Self {
            name: String::new(),
            category: None,
            status: Some(1),
            duration: "30".into(),
            notes: String::new(),
        }
    }
}

impl Record {
    fn errors(&self) -> [(&'static str, Option<&'static str>); 3] {
        let n = self.name.trim().chars().count();
        [
            (
                "name",
                match n {
                    0 => Some("请输入名称"),
                    41.. => Some("最多 40 个字"),
                    _ => None,
                },
            ),
            (
                "duration",
                DURATION
                    .parse(&self.duration)
                    .is_none()
                    .then_some("请输入 1 到 1440 的整数"),
            ),
            (
                "notes",
                (self.notes.chars().count() > 500).then_some("最多 500 个字"),
            ),
        ]
    }

    pub fn first_error(&self) -> Option<Id> {
        self.errors()
            .into_iter()
            .find_map(|(key, error)| error.map(|_| field(key)))
    }

    pub fn valid(&self) -> bool {
        self.first_error().is_none()
            && self
                .category
                .is_none_or(|c| CATEGORIES.iter().any(|(v, _)| *v == c))
            && STATES.iter().any(|(v, _)| Some(*v) == self.status)
    }
}

pub(super) fn show(ui: &mut Ui, a: Appearance, session: &mut EditSession<Record>, validate: bool) {
    let errors = session.draft.errors();
    let entry = |index: usize, label, hint| Field {
        id: field(errors[index].0),
        label,
        hint,
        error: if validate { errors[index].1 } else { None },
    };
    let gap = ui.spacing().item_spacing.y;
    let name = entry(0, "名称", "为这条记录取个名字").text(ui, a, &mut session.draft.name);
    ui.add_space(gap);
    let (category, status) = ui.columns(2, |columns| {
        let category = kit::Selector {
            id: field("category"),
            label: "分类",
            placeholder: "选择分类",
            options: CATEGORIES,
            searchable: true,
        }
        .show(&mut columns[0], a, &mut session.draft.category);
        let status = kit::Selector {
            id: field("status"),
            label: "状态",
            placeholder: "选择状态",
            options: STATES,
            searchable: false,
        }
        .show(&mut columns[1], a, &mut session.draft.status);
        (category, status)
    });
    ui.add_space(gap);
    let duration =
        entry(1, "预计时长", "1 至 1440").number(ui, a, &mut session.draft.duration, DURATION);
    ui.add_space(gap);
    let rows = if ui.ctx().content_rect().height() < 540. {
        2
    } else {
        3
    };
    let notes =
        entry(2, "备注", "补充说明（选填）").multiline(ui, a, &mut session.draft.notes, rows);
    for r in [name, category, status, duration, notes] {
        if r.has_focus() {
            session.remember(r.id);
        }
    }
}
