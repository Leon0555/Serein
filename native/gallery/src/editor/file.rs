//! Sample data is separate from both the library and the gallery preferences.
use super::Record;
use std::{fs, io, path::Path};

pub(super) fn samples() -> Vec<Record> {
    [
        (
            "湖畔日落",
            1,
            2,
            "45",
            "画下太阳落到山脊前的最后一束光。\n留意水面上从橙红到浅金的过渡。",
        ),
        ("海上来信", 4, 1, "30", "把航路上的见闻整理成一封信。"),
        (
            "松林散步",
            2,
            3,
            "60",
            "清晨出发，带上长焦镜头，记录水杉和薄雾。",
        ),
        ("鸢尾花园", 3, 2, "90", "从花瓣的明暗中提取一组紫色。"),
        (
            "雪山夜色",
            2,
            1,
            "120",
            "日落后等待月亮升起，拍一组雪山夜景。",
        ),
    ]
    .into_iter()
    .map(|(name, cat, status, duration, notes)| Record {
        name: name.into(),
        category: Some(cat),
        status: Some(status),
        duration: duration.into(),
        notes: notes.into(),
    })
    .collect()
}

pub(super) fn read(path: &Path) -> io::Result<Vec<Record>> {
    let data = match fs::read(path) {
        Ok(v) => v,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(samples()),
        Err(e) => return Err(e),
    };
    let records: Vec<Record> = serde_json::from_slice(&data)?;
    if records.iter().all(Record::valid) {
        Ok(records)
    } else {
        Err(io::ErrorKind::InvalidData.into())
    }
}

pub(super) fn message(error: &io::Error) -> &'static str {
    match error.kind() {
        io::ErrorKind::AlreadyExists => "记录已在其他窗口更改。请复制草稿后重新打开预览。",
        io::ErrorKind::InvalidData => "记录文件无法读取。请先修复文件再重试，草稿仍保留。",
        _ => "未能保存。请检查文件权限或磁盘空间，草稿仍保留。",
    }
}

pub(super) fn persist(
    path: Option<&Path>,
    items: &[Record],
    index: Option<usize>,
    mut item: Record,
) -> io::Result<(Vec<Record>, usize)> {
    item.name = item.name.trim().to_owned();
    item.duration = item.duration.trim().to_owned();
    if !item.valid() {
        return Err(io::ErrorKind::InvalidInput.into());
    }
    let mut updated = items.to_vec();
    let i = index.unwrap_or(items.len());
    if i == items.len() {
        updated.push(item);
    } else {
        updated[i] = item;
    }
    if let Some(p) = path {
        // Never replace changes made since the gallery loaded this snapshot.
        if read(p)? != items {
            return Err(io::ErrorKind::AlreadyExists.into());
        }
        crate::storage::save(p, &updated)?;
    }
    Ok((updated, i))
}
