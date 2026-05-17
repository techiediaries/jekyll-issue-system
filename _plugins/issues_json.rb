require 'json'

# ============================================================
# Jekyll Issue System — issues_json.rb
# ============================================================
# Reads posts with `issue: N` in front matter and generates
# per-issue JSON files at /assets/issues/N.json.
#
# Configuration (optional, in _config.yml):
#
#   issue_system:
#     structure_key: home_structure   # _data key for your stage/category YAML
#     output_dir: assets/issues       # where JSON files are written
#     max_posts: 5                    # posts per category per issue
#     menu_key: menu                  # _data key for nav menu (or omit)
#     menu_items_key: main            # sub-key inside menu data
#     menu_label_field: title         # field used as nav label
# ============================================================

module Jekyll
  class IssuesJsonGenerator < Generator
    safe true
    priority :low

    def generate(site)
      cfg           = site.config['issue_system'] || {}
      structure_key = cfg['structure_key']    || 'home_structure'
      output_dir    = cfg['output_dir']       || 'assets/issues'
      max_posts     = (cfg['max_posts']       || 5).to_i
      menu_key      = cfg['menu_key']         || 'menu'
      menu_items    = cfg['menu_items_key']   || 'main'
      label_field   = cfg['menu_label_field'] || 'title'

      return unless site.data[structure_key]

      # Group posts by issue number
      issues = {}
      site.posts.docs.each do |post|
        n = post.data['issue']
        next unless n
        n = n.to_i
        issues[n] ||= []
        issues[n] << post
      end

      return if issues.empty?

      latest_num = issues.keys.max

      issues.each do |num, posts|
        json = build_issue_json(site, num, posts, structure_key, max_posts, menu_key, menu_items, label_field)
        site.pages << IssueJsonPage.new(site, site.source, output_dir, "#{num}.json", json)
        Jekyll.logger.info "Issues JSON:", "Generated #{output_dir}/#{num}.json (#{posts.size} posts)"
      end

      # current.json → always the latest issue
      latest_json = build_issue_json(site, latest_num, issues[latest_num], structure_key, max_posts, menu_key, menu_items, label_field)
      site.pages << IssueJsonPage.new(site, site.source, output_dir, "current.json", latest_json)

      # index.json → list of all issues for navigation
      index = {
        'latest' => latest_num,
        'issues' => issues.keys.sort.map { |n| { 'number' => n, 'url' => "/#{output_dir}/#{n}.json" } }
      }
      site.pages << IssueJsonPage.new(site, site.source, output_dir, "index.json", index)

      Jekyll.logger.info "Issues JSON:", "current.json → Issue #{latest_num} | #{issues.size} issue(s) total"
    end

    private

    def build_issue_json(site, num, issue_posts, structure_key, max_posts, menu_key, menu_items, label_field)
      structure = Marshal.load(Marshal.dump(site.data[structure_key]))

      # Index this issue's posts by category for fast lookup
      posts_by_cat = {}
      issue_posts.each do |post|
        (post.data['categories'] || []).each do |cat|
          posts_by_cat[cat] ||= []
          posts_by_cat[cat] << post
        end
      end

      # Inject filtered posts into each category
      if structure['stages']
        structure['stages'].each do |stage|
          (stage['categories'] || []).each do |cat|
            key = cat['key']
            cat_posts = (posts_by_cat[key] || []).first(max_posts)
            cat['posts'] = cat_posts.map do |post|
              {
                'title'   => post.data['title'],
                'url'     => post.url,
                'excerpt' => post.data['excerpt'] ? post.data['excerpt'].strip : '',
                'date'    => post.date.strftime("%Y-%m-%d"),
                'image'   => post.data['image'] || cat['images']&.first
              }
            end
          end
        end
      end

      # Inject nav menu if available
      menu_data = site.data[menu_key]
      if menu_data && menu_data[menu_items]
        structure['menu'] = menu_data[menu_items].map do |item|
          { 'label' => item[label_field], 'url' => item['url'] }
        end
      end

      structure['issue'] = { 'number' => num }
      structure
    end
  end

  class IssueJsonPage < Page
    def initialize(site, base, dir, name, data)
      @site = site
      @base = base
      @dir  = dir
      @name = name
      self.process(@name)
      self.data = { 'layout' => nil, 'permalink' => "/#{dir}/#{name}" }
      self.content = JSON.generate(data)
    end
  end
end
